;; Rosen wrapped asset on Kadena
;;
;; A fungible-v2 token with a fixed supply. The whole supply is created once,
;; in the transaction that deploys the module, and placed in the bridge wallet.
;; There is no mint and no burn function, and the module cannot be upgraded, so
;; the supply can never change. The bridge pays users out of its wallet and
;; receives tokens back when users bridge out, like any other holder.
;;
;; Template values, replaced before deployment (see render.py):
;;   {{NAMESPACE}}       namespace of the module
;;   {{MODULE}}          module name, e.g. rsERG
;;   {{BRIDGE_ACCOUNT}}  the bridge wallet, a single-key account (k:...)
;;   {{SUPPLY}}          total supply as a decimal, e.g. 97739924.0
;;   {{DECIMALS}}        number of decimal places, e.g. 9
;;
;; The deployment transaction must carry the keyset of the bridge wallet in its
;; data under "bridge-guard"; it is checked against the account name.

(namespace "{{NAMESPACE}}")

(module {{MODULE}} GOVERNANCE

  @doc "Rosen wrapped asset: fixed supply held by the bridge wallet, not upgradable"

  (implements fungible-v2)

  ; --------------------------------------------------------------------------
  ; Schemas and tables

  (defschema account-schema
    balance:decimal
    guard:guard)

  (deftable accounts:{account-schema})

  ; --------------------------------------------------------------------------
  ; Constants

  (defconst BRIDGE_ACCOUNT:string "{{BRIDGE_ACCOUNT}}"
    "The bridge wallet which receives the whole supply at deployment")

  (defconst SUPPLY:decimal {{SUPPLY}}
    "Total supply. It never changes")

  (defconst DECIMALS:integer {{DECIMALS}}
    "Number of decimal places of an amount")

  (defconst MINIMUM_ACCOUNT_LENGTH:integer 3)
  (defconst MAXIMUM_ACCOUNT_LENGTH:integer 256)

  ; --------------------------------------------------------------------------
  ; Capabilities

  (defcap GOVERNANCE ()
    @doc "Nobody can upgrade this module"
    (enforce false "This module cannot be upgraded"))

  (defcap DEBIT (sender:string)
    @doc "Capability for debiting an account, guarded by the account guard"
    (enforce (!= sender "") "valid sender")
    (enforce-guard (at 'guard (read accounts sender))))

  (defcap CREDIT (receiver:string)
    @doc "Capability for crediting an account"
    (enforce (!= receiver "") "valid receiver"))

  (defcap ROTATE (account:string)
    @doc "Capability for rotating the guard of an account"
    @managed
    true)

  (defcap TRANSFER:bool (sender:string receiver:string amount:decimal)
    @managed amount TRANSFER-mgr
    (enforce (!= sender receiver) "same sender and receiver")
    (enforce-unit amount)
    (enforce (> amount 0.0) "Positive amount")
    (compose-capability (DEBIT sender))
    (compose-capability (CREDIT receiver)))

  (defun TRANSFER-mgr:decimal (managed:decimal requested:decimal)
    (let ((newbal (- managed requested)))
      (enforce (>= newbal 0.0)
        (format "TRANSFER exceeded for balance {}" [managed]))
      newbal))

  ; --------------------------------------------------------------------------
  ; Checks

  (defun enforce-unit:bool (amount:decimal)
    @doc "Enforce the precision of an amount"
    (enforce (= (floor amount DECIMALS) amount)
      (format "Amount violates minimum precision: {}" [amount])))

  (defun validate-account (account:string)
    @doc "Enforce that an account name has a valid length and character set"
    (enforce (is-charset CHARSET_LATIN1 account)
      (format "Account does not conform to the charset: {}" [account]))
    (let ((account-length (length account)))
      (enforce (>= account-length MINIMUM_ACCOUNT_LENGTH)
        (format "Account name does not conform to the min length requirement: {}" [account]))
      (enforce (<= account-length MAXIMUM_ACCOUNT_LENGTH)
        (format "Account name does not conform to the max length requirement: {}" [account]))))

  (defun enforce-reserved:bool (account:string guard:guard)
    @doc "A name with a reserved prefix (like k:) must be the principal of its guard"
    (if (validate-principal guard account)
      true
      (enforce (!= ":" (take 1 (drop 1 account)))
        (format "Reserved protocol guard violation: {}" [account]))))

  ; --------------------------------------------------------------------------
  ; Deployment

  (defun init:string ()
    @doc "Creates the whole supply in the bridge wallet. It works exactly once: \
         \the account of the bridge wallet is created here, and creating it a \
         \second time fails."
    (let ((guard:guard (read-keyset "bridge-guard")))
      (enforce (is-principal BRIDGE_ACCOUNT) "The bridge account is not a principal account")
      (enforce (validate-principal guard BRIDGE_ACCOUNT)
        "The given guard does not belong to the bridge account")
      (enforce-unit SUPPLY)
      (enforce (> SUPPLY 0.0) "Positive supply")
      (insert accounts BRIDGE_ACCOUNT { "balance": SUPPLY, "guard": guard })
      (emit-event (TRANSFER "" BRIDGE_ACCOUNT SUPPLY))
      "Supply created in the bridge wallet"))

  (defun total-supply:decimal ()
    @doc "The total supply. It never changes"
    SUPPLY)

  ; --------------------------------------------------------------------------
  ; fungible-v2

  (defun precision:integer ()
    DECIMALS)

  (defun create-account:string (account:string guard:guard)
    (validate-account account)
    (enforce-reserved account guard)
    (insert accounts account { "balance": 0.0, "guard": guard })
    "Account created")

  (defun get-balance:decimal (account:string)
    (at 'balance (read accounts account)))

  (defun details:object{fungible-v2.account-details} (account:string)
    (with-read accounts account { "balance" := balance, "guard" := guard }
      { "account": account, "balance": balance, "guard": guard }))

  (defun rotate:string (account:string new-guard:guard)
    (with-capability (ROTATE account)
      (enforce (not (is-principal account))
        "It is unsafe for principal accounts to rotate their guard")
      (with-read accounts account { "guard" := old-guard }
        (enforce-guard old-guard)
        (update accounts account { "guard": new-guard })
        "Guard rotated")))

  (defun transfer:string (sender:string receiver:string amount:decimal)
    (enforce (!= sender receiver) "sender cannot be the receiver of a transfer")
    (validate-account sender)
    (validate-account receiver)
    (enforce (> amount 0.0) "transfer amount must be positive")
    (enforce-unit amount)
    (with-capability (TRANSFER sender receiver amount)
      (debit sender amount)
      (with-read accounts receiver { "guard" := guard }
        (credit receiver guard amount))))

  (defun transfer-create:string (sender:string receiver:string receiver-guard:guard amount:decimal)
    (enforce (!= sender receiver) "sender cannot be the receiver of a transfer")
    (validate-account sender)
    (validate-account receiver)
    (enforce (> amount 0.0) "transfer amount must be positive")
    (enforce-unit amount)
    (with-capability (TRANSFER sender receiver amount)
      (debit sender amount)
      (credit receiver receiver-guard amount)))

  (defun debit:string (account:string amount:decimal)
    @doc "Debit an amount from an account"
    (require-capability (DEBIT account))
    (with-read accounts account { "balance" := balance }
      (enforce (<= amount balance) "Insufficient funds")
      (update accounts account { "balance": (- balance amount) })
      "Debited"))

  (defun credit:string (account:string guard:guard amount:decimal)
    @doc "Credit an amount to an account, creating it if it does not exist"
    (require-capability (CREDIT account))
    (with-default-read accounts account
      { "balance": -1.0, "guard": guard }
      { "balance" := balance, "guard" := current-guard }
      (enforce (= current-guard guard) "account guards do not match")
      (let ((is-new (= balance -1.0)))
        (if is-new (enforce-reserved account guard) true)
        (write accounts account
          { "balance": (if is-new amount (+ balance amount))
          , "guard": current-guard })
        "Credited")))

  (defpact transfer-crosschain:string
    (sender:string receiver:string receiver-guard:guard target-chain:string amount:decimal)
    @doc "Not supported: this token lives on the bridge chain only"
    (step (enforce false "Cross-chain transfers are not supported for this token")))
)

(create-table accounts)
(init)
