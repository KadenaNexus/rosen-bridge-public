// a real account on Kadena mainnet (chain 2)
export const kadenaAddress =
  'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15';
export const encodedKadenaAddress =
  '5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15';

export const invalidAddresses = {
  namedAccount: 'alice',
  keysetRefAccount: 'w:Zf9RMQL6C5mOdYhaeYdrHZpMCeCkCy9aNEhsmNBOQ3w:keys-any',
  capabilityAccount: 'c:TLKMz0rO15FnZARzjvdoT6FHMGWqc8NGI0V_p2KvjY4',
  shortKey: 'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c',
  longKey:
    'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c1500',
  upperCaseKey:
    'k:5FD26D2399244E1C476984D4DB059F0C46558B7D8677243DBD8FD35722FA3C15',
  nonHexKey:
    'k:zfd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
  upperCasePrefix:
    'K:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
  empty: '',
};

export const invalidEncodedAddresses = {
  withPrefix:
    'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
  with0x: '0x5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
  short: '5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c',
  upperCase: '5FD26D2399244E1C476984D4DB059F0C46558B7D8677243DBD8FD35722FA3C15',
  empty: '',
};
