// Real responses of a Kadena mainnet node (mainnet01, chain 2).

export const networkId = 'mainnet01';
export const chainId = '2';
export const address =
  'k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725';
export const kbUsdc = 'n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC';

export const tipHash = 'L4EnsdqksQNHgk-RAinTkmgDJSi2AUQbhM3E9lGeU10';
export const tipHeight = 7459352;
// time of the tip block in seconds
export const tipTime = 1796324775;

export const blockHash = 'ifcAXdeRSJECYuRVc91HwBYrrnzjK5Mg5LJyJrWvPEc';
export const blockHeight = 7453499;
export const payloadHash = 'QduyMGfTvC2TQ7AMotgVDvqytfkxLV-Nh2MFgxOnwqc';
export const txId = 'io-OBJOZv8Eb1WyKk2wcYMyqj5VboUKXxBzdpVm7Abg';
export const failedTxId = 'LBz95q_OWOiFIjHEv11VSl6VCcZVGwSv91MS7NukzG0';

// GET /cut (chains 1 to 3 only)
export const cutResponse = {
  hashes: {
    '1': {
      height: 7459352,
      hash: 'oS2L4qERRjXHnQMKxFTPNxvA3cZtzt9asuydTdbEgAQ',
    },
    '2': {
      height: 7459352,
      hash: 'L4EnsdqksQNHgk-RAinTkmgDJSi2AUQbhM3E9lGeU10',
    },
    '3': {
      height: 7459352,
      hash: 'biECzHdKrCLD4K8_YxT-eHUIq6RmI-FShf2FIT1ZmYw',
    },
  },
};

// GET /chain/2/header/<tipHash>
export const tipHeaderResponse = {
  nonce: '3928982321587639829',
  creationTime: 1796324775205000,
  parent: 'RLoOF61lUJ2LT2SSjwCZ-t1_MPFtLz8ts1UXbkuqV58',
  adjacents: {
    '12': 'izpe2Ys7C1r40wvoc-9wCxIYcu0uo2ISxiJk3V-GqcM',
    '17': '6tFdg-yb-KOqNClA0G7Rt76ibna36ofjfNKh2VCVsOY',
    '7': 'Hfazqqf3vlxuj0zcW9digDlqESC1gteTMT2CzkXw4sY',
  },
  target: 'tcDgvrCZcpkk637Q4gNx3PAX8jGTZFUa3QIAAAAAAAA',
  payloadHash: 'VuD9EoZoHXaESOu1xw3zU7r0RGGZtgCo09W4ycd916s',
  chainId: 2,
  weight: 'nWvk53kA9xuMXAIAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  height: 7459352,
  chainwebVersion: 'mainnet01',
  epochStart: 1796323687091000,
  featureFlags: 1,
  hash: 'L4EnsdqksQNHgk-RAinTkmgDJSi2AUQbhM3E9lGeU10',
};

// GET /chain/2/header/<blockHash>
export const blockHeaderResponse = {
  nonce: '8796811505428273377',
  creationTime: 1796149175629954,
  parent: '_fYn6ySHFg9mgxg1ekZryiy69xfg6trmfJB_cWlwEYk',
  adjacents: {
    '12': 'VsA-gs6yv5JNQRboS2Yfe-lazi2EHc0A4neFR1wdncg',
    '17': 'kuFRipU2KgOLkcp-g0WSI-Z01j2IMDpIbLCANh_fDpI',
    '7': '8c7d4oLbFpuuvau_JzmHcrD0x-6LirI-0nAZ9AkIc48',
  },
  target: 'JCi0kbUcDuxS8jGo1HUkSffw9YoqaDD46gIAAAAAAAA',
  payloadHash: 'QduyMGfTvC2TQ7AMotgVDvqytfkxLV-Nh2MFgxOnwqc',
  chainId: 2,
  weight: 'xC9eFbSAUVKEXAIAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  height: 7453499,
  chainwebVersion: 'mainnet01',
  epochStart: 1796147225084878,
  featureFlags: 1,
  hash: 'ifcAXdeRSJECYuRVc91HwBYrrnzjK5Mg5LJyJrWvPEc',
};

// POST /chain/2/header/branch?minheight=<blockHeight>&maxheight=<blockHeight>
export const branchResponse = {
  limit: 1,
  items: [
    {
      nonce: '8796811505428273377',
      creationTime: 1796149175629954,
      parent: '_fYn6ySHFg9mgxg1ekZryiy69xfg6trmfJB_cWlwEYk',
      adjacents: {
        '12': 'VsA-gs6yv5JNQRboS2Yfe-lazi2EHc0A4neFR1wdncg',
        '17': 'kuFRipU2KgOLkcp-g0WSI-Z01j2IMDpIbLCANh_fDpI',
        '7': '8c7d4oLbFpuuvau_JzmHcrD0x-6LirI-0nAZ9AkIc48',
      },
      target: 'JCi0kbUcDuxS8jGo1HUkSffw9YoqaDD46gIAAAAAAAA',
      payloadHash: 'QduyMGfTvC2TQ7AMotgVDvqytfkxLV-Nh2MFgxOnwqc',
      chainId: 2,
      weight: 'xC9eFbSAUVKEXAIAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      height: 7453499,
      chainwebVersion: 'mainnet01',
      epochStart: 1796147225084878,
      featureFlags: 1,
      hash: 'ifcAXdeRSJECYuRVc91HwBYrrnzjK5Mg5LJyJrWvPEc',
    },
  ],
  next: null,
};

// an orphaned block at height 7451096 and the canonical block at the same height
export const orphanBlockHash = 'dJ1eIslHEEEwt6Nkzd4tAV56N8X8IANkRLiVUHLKFWk';
export const orphanHeaderResponse = {
  nonce: '11735204915655381603',
  creationTime: 1796076786162734,
  parent: 'sQ6Jx3CZX6Ob3KcPNdtf5ce3ABt_Em07PsvcqghB2Kc',
  adjacents: {
    '12': '1jpQ30ZgYqcq38s_cisiIlP_OKitD_DzDbxjYI0E8p4',
    '17': 'WI-6V8YD3IgJTXpY9bHcp_e6DWaxZhs8iloDPxdvipc',
    '7': 'Qn5OVWUw-H5EL73xIbYJo4vGd6xzymSSqYc_1HDOmvY',
  },
  target: 'tWhTYLdUYCdJib4qxNklGDkKRBZp-Mgy1AIAAAAAAAA',
  payloadHash: 'GdxYypYsl5l0Z1AQ4EqEVubr7f-WDMb8OBtaa4k9_zs',
  chainId: 2,
  weight: 'b-Q-cdrhSvyAXAIAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  height: 7451096,
  chainwebVersion: 'mainnet01',
  epochStart: 1796075116296798,
  featureFlags: 1,
  hash: 'dJ1eIslHEEEwt6Nkzd4tAV56N8X8IANkRLiVUHLKFWk',
};
export const orphanBranchResponse = {
  limit: 1,
  items: [
    {
      nonce: '12109880088980779931',
      creationTime: 1796076788940622,
      parent: 'sQ6Jx3CZX6Ob3KcPNdtf5ce3ABt_Em07PsvcqghB2Kc',
      adjacents: {
        '12': '1jpQ30ZgYqcq38s_cisiIlP_OKitD_DzDbxjYI0E8p4',
        '17': 'WI-6V8YD3IgJTXpY9bHcp_e6DWaxZhs8iloDPxdvipc',
        '7': 'Qn5OVWUw-H5EL73xIbYJo4vGd6xzymSSqYc_1HDOmvY',
      },
      target: 'tWhTYLdUYCdJib4qxNklGDkKRBZp-Mgy1AIAAAAAAAA',
      payloadHash: 'NoWla2AI2RfZlbEzyIrroSKsvKod2LPW4g0tA1V6Ut0',
      chainId: 2,
      weight: 'b-Q-cdrhSvyAXAIAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      height: 7451096,
      chainwebVersion: 'mainnet01',
      epochStart: 1796075116296798,
      featureFlags: 1,
      hash: 'slI2M58p8AHjftTmYLulLPWySYY-cKfmkC3n6CcSsBU',
    },
  ],
  next: null,
};

// GET /chain/2/payload/<payloadHash>/outputs
export const payloadOutputsResponse = {
  transactions: [
    [
      'eyJoYXNoIjoieFdvRUlJNkxUbUNlUUE4QWg2YWl1QXNKbmk3NmNiby10Wk1WQ2t5eDdtQSIsInNpZ3MiOlt7InNpZyI6Ijg4YjBlMzJhYWYzMzZhMjMxMDdkYWIzNGRhMmFhZWYzNjI1NzlmMGUwNGMwYWFkZjM1ZmM3OGM4ZTM5NzNlOWM0YjE4OTQ1OTlkZDdiMzg2ZTdjZjM2OTQwNDdkZjA4NDE1ZmE2MjRiYWRjZWVlNTY3YWE0M2NmYmJkNDljMTA3In0seyJzaWciOiIzMTBlMmI5YzcxNjUzM2VjNTc2NjkwOTA1YzA2YWI1YjgwZmJmMmM5OGExOTBhZGEwOTY3MjRjNDc0NzlhOWRjYzJkYTllMDY3MDdjYTFhYzE5YWU3NmQwM2YyOTIzZWEwM2FkNzZjMDM0Mjg3YWExOTUwMjI4OTNkNGQ5NmEwNCJ9XSwiY21kIjoie1wicGF5bG9hZFwiOntcImV4ZWNcIjp7XCJjb2RlXCI6XCIobl9mNmFhOTMyOGIxOWI4YmY3ZTc4ODYwM2JkNjY5ZGNmNTQ5ZTA3NTc1LmJyby1kZXgtY29yZS1CUk8ta2JVU0RDLU0uY2FuY2VsLW9yZGVyIDYxMTM2NjA2MTY5NjM4NzAzNTc1NClcIixcImRhdGFcIjp7fX19LFwibm9uY2VcIjpcImtqczpub25jZToxNzk2MTQ5MTQ2NzA0XCIsXCJzaWduZXJzXCI6W3tcInB1YktleVwiOlwiN2I5YzhhMDQ4Yjg5ZGY5YjNiYzU3ZDZlMTMzMzgxYjA5NDAzMGM5M2ZhM2IxZGZiM2I2NTNhNDJiMGMxZDUwZVwiLFwic2NoZW1lXCI6XCJFRDI1NTE5XCIsXCJjbGlzdFwiOlt7XCJuYW1lXCI6XCJjb2luLkdBU1wiLFwiYXJnc1wiOltdfV19LHtcInB1YktleVwiOlwiMTE3ZTE0NzBmNDY0MWFkMTdjMmJkMWU4NGI1ZWQ2YmM1MGI3OWUxZTQ1MWVkZjJiZjZlMzk3MjA4M2ViZjNhOVwiLFwic2NoZW1lXCI6XCJFRDI1NTE5XCIsXCJjbGlzdFwiOlt7XCJuYW1lXCI6XCJuX2Y2YWE5MzI4YjE5YjhiZjdlNzg4NjAzYmQ2NjlkY2Y1NDllMDc1NzUuYnJvLWRleC1jb3JlLUJSTy1rYlVTREMtTS5DQU5DRUwtT1JERVJcIixcImFyZ3NcIjpbe1wiaW50XCI6XCI2MTEzNjYwNjE2OTYzODcwMzU3NTRcIn1dfV19XSxcIm1ldGFcIjp7XCJnYXNMaW1pdFwiOjUwMDAsXCJnYXNQcmljZVwiOjEuMWUtOCxcInNlbmRlclwiOlwiazo3YjljOGEwNDhiODlkZjliM2JjNTdkNmUxMzMzODFiMDk0MDMwYzkzZmEzYjFkZmIzYjY1M2E0MmIwYzFkNTBlXCIsXCJ0dGxcIjoyODgwMCxcImNyZWF0aW9uVGltZVwiOjE3OTYxNDkxNDYsXCJjaGFpbklkXCI6XCIyXCJ9LFwibmV0d29ya0lkXCI6XCJtYWlubmV0MDFcIn0ifQ',
      'eyJnYXMiOjc0OSwicmVzdWx0Ijp7InN0YXR1cyI6InN1Y2Nlc3MiLCJkYXRhIjp0cnVlfSwicmVxS2V5IjoieFdvRUlJNkxUbUNlUUE4QWg2YWl1QXNKbmk3NmNiby10Wk1WQ2t5eDdtQSIsImxvZ3MiOiJNSVFLeHhIVzFGV0tjX3N1STFrc3A3SW9FcXpnYUJOWWdsa1U4SDFKWDVVIiwiZXZlbnRzIjpbeyJwYXJhbXMiOlsiYzpvanV3UG5DdlFHMW0zMm9PS1Q5S0FmRWJ1Z1VSRWF0MGxkZTJGWHBHTFl3IiwiazoxMTdlMTQ3MGY0NjQxYWQxN2MyYmQxZTg0YjVlZDZiYzUwYjc5ZTFlNDUxZWRmMmJmNmUzOTcyMDgzZWJmM2E5IiwxLjMyZS00XSwibmFtZSI6IlRSQU5TRkVSIiwibW9kdWxlIjp7Im5hbWVzcGFjZSI6Im5fNTgyZmVkMTFhZjAwZGM2MjY4MTJjZDc4OTBiYjg4ZTcyMDY3ZjI4YyIsIm5hbWUiOiJicm8ifSwibW9kdWxlSGFzaCI6ImJLdmRBNGZqRF9BUEw5aTVHZ1FGOTB5NURvdmxCTy1tQ2MwU1NZWFFFcTAifSx7InBhcmFtcyI6W3siaW50IjoiNjExMzY2MDYxNjk2Mzg3MDM1NzU0In1dLCJuYW1lIjoiQ0FOQ0VMLU9SREVSIiwibW9kdWxlIjp7Im5hbWVzcGFjZSI6Im5fZjZhYTkzMjhiMTliOGJmN2U3ODg2MDNiZDY2OWRjZjU0OWUwNzU3NSIsIm5hbWUiOiJicm8tZGV4LWNvcmUtQlJPLWtiVVNEQy1NIn0sIm1vZHVsZUhhc2giOiJOcUpERllNNGpvVlFoRktyQjJQZXZEUmhoS0dySFJwZXJmOEhzeE9aQ09RIn0seyJwYXJhbXMiOlsiazo3YjljOGEwNDhiODlkZjliM2JjNTdkNmUxMzMzODFiMDk0MDMwYzkzZmEzYjFkZmIzYjY1M2E0MmIwYzFkNTBlIiwiazplN2Y3MTMwZjM1OWZiMWY4Yzg3ODczYmY4NThhMGU5Y2JjM2MxMDU5ZjYyYWU3MTVlYzcyZTc2MGIwNTVlOWYzIiw4LjIzOWUtNl0sIm5hbWUiOiJUUkFOU0ZFUiIsIm1vZHVsZSI6eyJuYW1lc3BhY2UiOm51bGwsIm5hbWUiOiJjb2luIn0sIm1vZHVsZUhhc2giOiJrbEZrckxmcHlMVy1NM3hqVlBTZHFYRU1neFBQSmliUnRfRDZxaUJ3czZzIn1dLCJtZXRhRGF0YSI6bnVsbCwiY29udGludWF0aW9uIjpudWxsLCJ0eElkIjoxOTk1Njg4MH0',
    ],
    [
      'eyJoYXNoIjoiaW8tT0JKT1p2OEViMVd5S2syd2NZTXlxajVWYm9VS1h4QnpkcFZtN0FiZyIsInNpZ3MiOlt7InNpZyI6IjFmMWE3ODYyMzY0M2EyM2UxNDMwOWE0MjU0MzM0OTM4MzhjNjkwZWJiYzQ1OTE3ZTcwNmI4MTU5ZDNlMWVkODdhZjg5NjI3OTNkZDU2OTgzMjZjOTEyMDFiM2UwZWY3ZjIxNjM3ZTYyNmEyNmYzYjk4ZWIyZGZiMjMxMjMxNjBhIn1dLCJjbWQiOiJ7XCJuZXR3b3JrSWRcIjpcIm1haW5uZXQwMVwiLFwicGF5bG9hZFwiOntcImV4ZWNcIjp7XCJkYXRhXCI6e1wia3NcIjp7XCJrZXlzXCI6W1wiZjc3NWQ4NWM5YTdjNmY5ODg0ZDUyM2FmYzE2MTk1ZGI0ZGYzNWMzOTkzMDlkNzBjNDg5ZWFhNzJiZjhmOGFhZlwiXSxcInByZWRcIjpcImtleXMtYWxsXCJ9fSxcImNvZGVcIjpcIihjb2luLnRyYW5zZmVyLWNyZWF0ZSBcXFwiazo1ZmQyNmQyMzk5MjQ0ZTFjNDc2OTg0ZDRkYjA1OWYwYzQ2NTU4YjdkODY3NzI0M2RiZDhmZDM1NzIyZmEzYzE1XFxcIiBcXFwiazpmNzc1ZDg1YzlhN2M2Zjk4ODRkNTIzYWZjMTYxOTVkYjRkZjM1YzM5OTMwOWQ3MGM0ODllYWE3MmJmOGY4YWFmXFxcIiAocmVhZC1rZXlzZXQgXFxcImtzXFxcIikgNTAuMTQ0MDQyKVwifX0sXCJzaWduZXJzXCI6W3tcInB1YktleVwiOlwiNWZkMjZkMjM5OTI0NGUxYzQ3Njk4NGQ0ZGIwNTlmMGM0NjU1OGI3ZDg2NzcyNDNkYmQ4ZmQzNTcyMmZhM2MxNVwiLFwic2NoZW1lXCI6XCJFRDI1NTE5XCIsXCJjbGlzdFwiOlt7XCJuYW1lXCI6XCJjb2luLkdBU1wiLFwiYXJnc1wiOltdfSx7XCJuYW1lXCI6XCJjb2luLlRSQU5TRkVSXCIsXCJhcmdzXCI6W1wiazo1ZmQyNmQyMzk5MjQ0ZTFjNDc2OTg0ZDRkYjA1OWYwYzQ2NTU4YjdkODY3NzI0M2RiZDhmZDM1NzIyZmEzYzE1XCIsXCJrOmY3NzVkODVjOWE3YzZmOTg4NGQ1MjNhZmMxNjE5NWRiNGRmMzVjMzk5MzA5ZDcwYzQ4OWVhYTcyYmY4ZjhhYWZcIiw1MC4xNDQwNDJdfV19XSxcIm1ldGFcIjp7XCJjcmVhdGlvblRpbWVcIjoxNzk2MTQ5MTQ2LFwidHRsXCI6NjAwLFwiZ2FzTGltaXRcIjoxMjAwLFwiY2hhaW5JZFwiOlwiMlwiLFwiZ2FzUHJpY2VcIjoxZS03LFwic2VuZGVyXCI6XCJrOjVmZDI2ZDIzOTkyNDRlMWM0NzY5ODRkNGRiMDU5ZjBjNDY1NThiN2Q4Njc3MjQzZGJkOGZkMzU3MjJmYTNjMTVcIn0sXCJub25jZVwiOlwiZmlybWFkb3ItMTc5NjE0OTE2MVwifSJ9',
      'eyJnYXMiOjI0NSwicmVzdWx0Ijp7InN0YXR1cyI6InN1Y2Nlc3MiLCJkYXRhIjoiV3JpdGUgc3VjY2VlZGVkIn0sInJlcUtleSI6ImlvLU9CSk9adjhFYjFXeUtrMndjWU15cWo1VmJvVUtYeEJ6ZHBWbTdBYmciLCJsb2dzIjoiRkZtSk9nSXJSSDVReDRjOVBXLWZQNWpYdFRucmx1SWE3eXYzT0lBaXFyWSIsImV2ZW50cyI6W3sicGFyYW1zIjpbIms6NWZkMjZkMjM5OTI0NGUxYzQ3Njk4NGQ0ZGIwNTlmMGM0NjU1OGI3ZDg2NzcyNDNkYmQ4ZmQzNTcyMmZhM2MxNSIsIms6Zjc3NWQ4NWM5YTdjNmY5ODg0ZDUyM2FmYzE2MTk1ZGI0ZGYzNWMzOTkzMDlkNzBjNDg5ZWFhNzJiZjhmOGFhZiIsNTAuMTQ0MDQyXSwibmFtZSI6IlRSQU5TRkVSIiwibW9kdWxlIjp7Im5hbWVzcGFjZSI6bnVsbCwibmFtZSI6ImNvaW4ifSwibW9kdWxlSGFzaCI6ImtsRmtyTGZweUxXLU0zeGpWUFNkcVhFTWd4UFBKaWJSdF9ENnFpQndzNnMifSx7InBhcmFtcyI6WyJrOjVmZDI2ZDIzOTkyNDRlMWM0NzY5ODRkNGRiMDU5ZjBjNDY1NThiN2Q4Njc3MjQzZGJkOGZkMzU3MjJmYTNjMTUiLCJrOmU3ZjcxMzBmMzU5ZmIxZjhjODc4NzNiZjg1OGEwZTljYmMzYzEwNTlmNjJhZTcxNWVjNzJlNzYwYjA1NWU5ZjMiLDIuNDVlLTVdLCJuYW1lIjoiVFJBTlNGRVIiLCJtb2R1bGUiOnsibmFtZXNwYWNlIjpudWxsLCJuYW1lIjoiY29pbiJ9LCJtb2R1bGVIYXNoIjoia2xGa3JMZnB5TFctTTN4alZQU2RxWEVNZ3hQUEppYlJ0X0Q2cWlCd3M2cyJ9XSwibWV0YURhdGEiOm51bGwsImNvbnRpbnVhdGlvbiI6bnVsbCwidHhJZCI6MTk5NTY4ODN9',
    ],
    [
      'eyJoYXNoIjoiczFUMHRjeUFadlNkNDlha0ozTVJsZEZhaXdJTWpyOU9zN2FtbmRLTWQ4RSIsInNpZ3MiOlt7InNpZyI6ImMzZjcxNGIxYWUxOWFmZGIyZDg4NGNhMzYwMzcwMzE1MmMwY2I5NDQ1ZDRiOTkwOWJlZDUyNGZhNzYwNzY3NWM1OGFmMTJiYTRhYzVlMTI5MTkxYjY4MDUxNzc4ZDcwMzA2YTdmMDg3NTVkMGRmZjRmNzFjMzBkNjlmYTAzODAxIn1dLCJjbWQiOiJ7XCJuZXR3b3JrSWRcIjpcIm1haW5uZXQwMVwiLFwicGF5bG9hZFwiOntcImV4ZWNcIjp7XCJkYXRhXCI6e1wia3NcIjp7XCJrZXlzXCI6W1wiMWE1ZDg3ODQ3NjE0NDlkZTlmYjc0NjEzODMyZWMxNzJlMWFjN2UxYWJhZDM2ODNjNjkxMWJmMDUzNzVmZTBiNlwiXSxcInByZWRcIjpcImtleXMtYWxsXCJ9fSxcImNvZGVcIjpcIihjb2luLnRyYW5zZmVyLWNyZWF0ZSBcXFwiazo1ZmQyNmQyMzk5MjQ0ZTFjNDc2OTg0ZDRkYjA1OWYwYzQ2NTU4YjdkODY3NzI0M2RiZDhmZDM1NzIyZmEzYzE1XFxcIiBcXFwiazoxYTVkODc4NDc2MTQ0OWRlOWZiNzQ2MTM4MzJlYzE3MmUxYWM3ZTFhYmFkMzY4M2M2OTExYmYwNTM3NWZlMGI2XFxcIiAocmVhZC1rZXlzZXQgXFxcImtzXFxcIikgNTUuNjM1NDI5KVwifX0sXCJzaWduZXJzXCI6W3tcInB1YktleVwiOlwiNWZkMjZkMjM5OTI0NGUxYzQ3Njk4NGQ0ZGIwNTlmMGM0NjU1OGI3ZDg2NzcyNDNkYmQ4ZmQzNTcyMmZhM2MxNVwiLFwic2NoZW1lXCI6XCJFRDI1NTE5XCIsXCJjbGlzdFwiOlt7XCJuYW1lXCI6XCJjb2luLkdBU1wiLFwiYXJnc1wiOltdfSx7XCJuYW1lXCI6XCJjb2luLlRSQU5TRkVSXCIsXCJhcmdzXCI6W1wiazo1ZmQyNmQyMzk5MjQ0ZTFjNDc2OTg0ZDRkYjA1OWYwYzQ2NTU4YjdkODY3NzI0M2RiZDhmZDM1NzIyZmEzYzE1XCIsXCJrOjFhNWQ4Nzg0NzYxNDQ5ZGU5ZmI3NDYxMzgzMmVjMTcyZTFhYzdlMWFiYWQzNjgzYzY5MTFiZjA1Mzc1ZmUwYjZcIiw1NS42MzU0MjldfV19XSxcIm1ldGFcIjp7XCJjcmVhdGlvblRpbWVcIjoxNzk2MTQ5MTQ2LFwidHRsXCI6NjAwLFwiZ2FzTGltaXRcIjoxMjAwLFwiY2hhaW5JZFwiOlwiMlwiLFwiZ2FzUHJpY2VcIjoxZS03LFwic2VuZGVyXCI6XCJrOjVmZDI2ZDIzOTkyNDRlMWM0NzY5ODRkNGRiMDU5ZjBjNDY1NThiN2Q4Njc3MjQzZGJkOGZkMzU3MjJmYTNjMTVcIn0sXCJub25jZVwiOlwiZmlybWFkb3ItMTc5NjE0OTE2MVwifSJ9',
      'eyJnYXMiOjI0NSwicmVzdWx0Ijp7InN0YXR1cyI6InN1Y2Nlc3MiLCJkYXRhIjoiV3JpdGUgc3VjY2VlZGVkIn0sInJlcUtleSI6InMxVDB0Y3lBWnZTZDQ5YWtKM01SbGRGYWl3SU1qcjlPczdhbW5kS01kOEUiLCJsb2dzIjoiMW4yRUVPdXh1c3FKeWF2ajNzRXBQYzg5djNLcXEtNU04Q2ZBLUFfZlY1VSIsImV2ZW50cyI6W3sicGFyYW1zIjpbIms6NWZkMjZkMjM5OTI0NGUxYzQ3Njk4NGQ0ZGIwNTlmMGM0NjU1OGI3ZDg2NzcyNDNkYmQ4ZmQzNTcyMmZhM2MxNSIsIms6MWE1ZDg3ODQ3NjE0NDlkZTlmYjc0NjEzODMyZWMxNzJlMWFjN2UxYWJhZDM2ODNjNjkxMWJmMDUzNzVmZTBiNiIsNTUuNjM1NDI5XSwibmFtZSI6IlRSQU5TRkVSIiwibW9kdWxlIjp7Im5hbWVzcGFjZSI6bnVsbCwibmFtZSI6ImNvaW4ifSwibW9kdWxlSGFzaCI6ImtsRmtyTGZweUxXLU0zeGpWUFNkcVhFTWd4UFBKaWJSdF9ENnFpQndzNnMifSx7InBhcmFtcyI6WyJrOjVmZDI2ZDIzOTkyNDRlMWM0NzY5ODRkNGRiMDU5ZjBjNDY1NThiN2Q4Njc3MjQzZGJkOGZkMzU3MjJmYTNjMTUiLCJrOmU3ZjcxMzBmMzU5ZmIxZjhjODc4NzNiZjg1OGEwZTljYmMzYzEwNTlmNjJhZTcxNWVjNzJlNzYwYjA1NWU5ZjMiLDIuNDVlLTVdLCJuYW1lIjoiVFJBTlNGRVIiLCJtb2R1bGUiOnsibmFtZXNwYWNlIjpudWxsLCJuYW1lIjoiY29pbiJ9LCJtb2R1bGVIYXNoIjoia2xGa3JMZnB5TFctTTN4alZQU2RxWEVNZ3hQUEppYlJ0X0Q2cWlCd3M2cyJ9XSwibWV0YURhdGEiOm51bGwsImNvbnRpbnVhdGlvbiI6bnVsbCwidHhJZCI6MTk5NTY4ODZ9',
    ],
    [
      'eyJoYXNoIjoiTzFqWWx5MVNHd0k4R051NlNBUEFkT1V3Z205VXFvSHMweVdrMUpVSXRrYyIsInNpZ3MiOlt7InNpZyI6ImRlYTg1N2I1MTczNDBlOThjZjk0YmNiNWM0MDI3MDFlZmE4NGEwNzU2ZjJhYjY3ZDVhMmNhYjM5MTY1ZWZkMjBhMGMwODg0Mjg0MjAwMTRiMTA3ODZiMzNhNzdjYjgyMGIwMGJlM2I4MWViOWRiOWMwNWU3NmUxNWI1Y2EwMDBiIn1dLCJjbWQiOiJ7XCJuZXR3b3JrSWRcIjpcIm1haW5uZXQwMVwiLFwicGF5bG9hZFwiOntcImV4ZWNcIjp7XCJkYXRhXCI6e1wia3NcIjp7XCJrZXlzXCI6W1wiNDA1MTY5YWNkODk5M2I2ZjI5YjBiMmYwYzYwN2IyNjkyMWM1ODI4MWFiODI2ZDBhNTU5NzdlNTA4Y2E4NDU3YlwiXSxcInByZWRcIjpcImtleXMtYWxsXCJ9fSxcImNvZGVcIjpcIihjb2luLnRyYW5zZmVyLWNyZWF0ZSBcXFwiazo1ZmQyNmQyMzk5MjQ0ZTFjNDc2OTg0ZDRkYjA1OWYwYzQ2NTU4YjdkODY3NzI0M2RiZDhmZDM1NzIyZmEzYzE1XFxcIiBcXFwiazo0MDUxNjlhY2Q4OTkzYjZmMjliMGIyZjBjNjA3YjI2OTIxYzU4MjgxYWI4MjZkMGE1NTk3N2U1MDhjYTg0NTdiXFxcIiAocmVhZC1rZXlzZXQgXFxcImtzXFxcIikgNTUuODcyMTc4KVwifX0sXCJzaWduZXJzXCI6W3tcInB1YktleVwiOlwiNWZkMjZkMjM5OTI0NGUxYzQ3Njk4NGQ0ZGIwNTlmMGM0NjU1OGI3ZDg2NzcyNDNkYmQ4ZmQzNTcyMmZhM2MxNVwiLFwic2NoZW1lXCI6XCJFRDI1NTE5XCIsXCJjbGlzdFwiOlt7XCJuYW1lXCI6XCJjb2luLkdBU1wiLFwiYXJnc1wiOltdfSx7XCJuYW1lXCI6XCJjb2luLlRSQU5TRkVSXCIsXCJhcmdzXCI6W1wiazo1ZmQyNmQyMzk5MjQ0ZTFjNDc2OTg0ZDRkYjA1OWYwYzQ2NTU4YjdkODY3NzI0M2RiZDhmZDM1NzIyZmEzYzE1XCIsXCJrOjQwNTE2OWFjZDg5OTNiNmYyOWIwYjJmMGM2MDdiMjY5MjFjNTgyODFhYjgyNmQwYTU1OTc3ZTUwOGNhODQ1N2JcIiw1NS44NzIxNzhdfV19XSxcIm1ldGFcIjp7XCJjcmVhdGlvblRpbWVcIjoxNzk2MTQ5MTQ1LFwidHRsXCI6NjAwLFwiZ2FzTGltaXRcIjoxMjAwLFwiY2hhaW5JZFwiOlwiMlwiLFwiZ2FzUHJpY2VcIjoxZS03LFwic2VuZGVyXCI6XCJrOjVmZDI2ZDIzOTkyNDRlMWM0NzY5ODRkNGRiMDU5ZjBjNDY1NThiN2Q4Njc3MjQzZGJkOGZkMzU3MjJmYTNjMTVcIn0sXCJub25jZVwiOlwiZmlybWFkb3ItMTc5NjE0OTE2MFwifSJ9',
      'eyJnYXMiOjI0NSwicmVzdWx0Ijp7InN0YXR1cyI6InN1Y2Nlc3MiLCJkYXRhIjoiV3JpdGUgc3VjY2VlZGVkIn0sInJlcUtleSI6Ik8xallseTFTR3dJOEdOdTZTQVBBZE9Vd2dtOVVxb0hzMHlXazFKVUl0a2MiLCJsb2dzIjoiRktuOS1GbzlxV0FHMnlzc2c5UVM3ODEtaklOSTBLdXJFNllsR3ZKN0Y2byIsImV2ZW50cyI6W3sicGFyYW1zIjpbIms6NWZkMjZkMjM5OTI0NGUxYzQ3Njk4NGQ0ZGIwNTlmMGM0NjU1OGI3ZDg2NzcyNDNkYmQ4ZmQzNTcyMmZhM2MxNSIsIms6NDA1MTY5YWNkODk5M2I2ZjI5YjBiMmYwYzYwN2IyNjkyMWM1ODI4MWFiODI2ZDBhNTU5NzdlNTA4Y2E4NDU3YiIsNTUuODcyMTc4XSwibmFtZSI6IlRSQU5TRkVSIiwibW9kdWxlIjp7Im5hbWVzcGFjZSI6bnVsbCwibmFtZSI6ImNvaW4ifSwibW9kdWxlSGFzaCI6ImtsRmtyTGZweUxXLU0zeGpWUFNkcVhFTWd4UFBKaWJSdF9ENnFpQndzNnMifSx7InBhcmFtcyI6WyJrOjVmZDI2ZDIzOTkyNDRlMWM0NzY5ODRkNGRiMDU5ZjBjNDY1NThiN2Q4Njc3MjQzZGJkOGZkMzU3MjJmYTNjMTUiLCJrOmU3ZjcxMzBmMzU5ZmIxZjhjODc4NzNiZjg1OGEwZTljYmMzYzEwNTlmNjJhZTcxNWVjNzJlNzYwYjA1NWU5ZjMiLDIuNDVlLTVdLCJuYW1lIjoiVFJBTlNGRVIiLCJtb2R1bGUiOnsibmFtZXNwYWNlIjpudWxsLCJuYW1lIjoiY29pbiJ9LCJtb2R1bGVIYXNoIjoia2xGa3JMZnB5TFctTTN4alZQU2RxWEVNZ3hQUEppYlJ0X0Q2cWlCd3M2cyJ9XSwibWV0YURhdGEiOm51bGwsImNvbnRpbnVhdGlvbiI6bnVsbCwidHhJZCI6MTk5NTY4ODl9',
    ],
    [
      'eyJoYXNoIjoiTDZlVHFRTi03THpxZ0hqWWVpQ1EwTldlNGpPVU9DLThpNy02UXJKMmt1cyIsInNpZ3MiOlt7InNpZyI6IjM5YTJmM2VkMTAyYWE1OGI4YzViY2IxZjJlZmUyMzdlNzcyNWY5MTJhZmY4NzUzZTFlNmUxYzFkOTc3NzM0Y2YzMGQwNzc0YzQzZTM5Yjg2NjM2ODgyOGYwZWIxZDcwYWJmZDFiYWQyYjcyZDUzNGY0MzE0M2QxNDE5ZTgzNDBjIn1dLCJjbWQiOiJ7XCJuZXR3b3JrSWRcIjogXCJtYWlubmV0MDFcIiwgXCJwYXlsb2FkXCI6IHtcImV4ZWNcIjoge1wiZGF0YVwiOiB7XCJrXCI6IFtcIjAxYjY5NzAwZjkxZTY5N2I0ZGY0MDc3OTZlOGE4N2VjYjc0M2U2MzRlYjliY2E1YTkzZmEyNGU5M2U4Yjk3MjVcIl19LCBcImNvZGVcIjogXCIoa2FkZGV4LmV4Y2hhbmdlLnN3YXAtZXhhY3Qtb3V0IDIxMTYuMCAxMi4xMDQ3ODQgW25fZTU5NTcyN2I2NTdmYmJiM2I4ZTM2MmEwNWE3YmI4ZDEyODY1YzFmZi5rYi1VU0RDIGNvaW5dIFxcXCJrOjAxYjY5NzAwZjkxZTY5N2I0ZGY0MDc3OTZlOGE4N2VjYjc0M2U2MzRlYjliY2E1YTkzZmEyNGU5M2U4Yjk3MjVcXFwiIFxcXCJrOjAxYjY5NzAwZjkxZTY5N2I0ZGY0MDc3OTZlOGE4N2VjYjc0M2U2MzRlYjliY2E1YTkzZmEyNGU5M2U4Yjk3MjVcXFwiIChyZWFkLWtleXNldCBcXFwia1xcXCIpKVwifX0sIFwic2lnbmVyc1wiOiBbe1wic2NoZW1lXCI6IFwiRUQyNTUxOVwiLCBcInB1YktleVwiOiBcIjAxYjY5NzAwZjkxZTY5N2I0ZGY0MDc3OTZlOGE4N2VjYjc0M2U2MzRlYjliY2E1YTkzZmEyNGU5M2U4Yjk3MjVcIiwgXCJhZGRyXCI6IFwiMDFiNjk3MDBmOTFlNjk3YjRkZjQwNzc5NmU4YTg3ZWNiNzQzZTYzNGViOWJjYTVhOTNmYTI0ZTkzZThiOTcyNVwiLCBcImNsaXN0XCI6IFt7XCJuYW1lXCI6IFwiY29pbi5HQVNcIiwgXCJhcmdzXCI6IFtdfSwge1wibmFtZVwiOiBcIm5fZTU5NTcyN2I2NTdmYmJiM2I4ZTM2MmEwNWE3YmI4ZDEyODY1YzFmZi5rYi1VU0RDLlRSQU5TRkVSXCIsIFwiYXJnc1wiOiBbXCJrOjAxYjY5NzAwZjkxZTY5N2I0ZGY0MDc3OTZlOGE4N2VjYjc0M2U2MzRlYjliY2E1YTkzZmEyNGU5M2U4Yjk3MjVcIiwgXCItcVh5Z2tnWTlZX0xkNTBRZGpCbmcxMkxJWFJxa2k0RW92dUZfT0o2RG1BXCIsIDEyLjEwNDc4NF19XX1dLCBcIm1ldGFcIjoge1wiY2hhaW5JZFwiOiBcIjJcIiwgXCJzZW5kZXJcIjogXCJrOjAxYjY5NzAwZjkxZTY5N2I0ZGY0MDc3OTZlOGE4N2VjYjc0M2U2MzRlYjliY2E1YTkzZmEyNGU5M2U4Yjk3MjVcIiwgXCJnYXNMaW1pdFwiOiAyNjAwLCBcImdhc1ByaWNlXCI6IDFlLTA4LCBcInR0bFwiOiA0MzIwMCwgXCJjcmVhdGlvblRpbWVcIjogMTc5NjE0OTE0N30sIFwibm9uY2VcIjogXCIyMDI2LTEyLTAxIDE4OjE5OjE3LjMxMjA4MFwifSJ9',
      'eyJnYXMiOjE5MTksInJlc3VsdCI6eyJzdGF0dXMiOiJzdWNjZXNzIiwiZGF0YSI6W3siYW1vdW50IjoxMi4wODA1NzUsInRva2VuIjoibl9lNTk1NzI3YjY1N2ZiYmIzYjhlMzYyYTA1YTdiYjhkMTI4NjVjMWZmLmtiLVVTREMifSx7ImFtb3VudCI6MjExNiwidG9rZW4iOiJjb2luIn1dfSwicmVxS2V5IjoiTDZlVHFRTi03THpxZ0hqWWVpQ1EwTldlNGpPVU9DLThpNy02UXJKMmt1cyIsImxvZ3MiOiJ0aWhPdUlKQXhEaVNNdElpdEpmV3dIV0Y4ck9tdVlMWVM1QW9COTlSUVY4IiwiZXZlbnRzIjpbeyJwYXJhbXMiOlsiazowMWI2OTcwMGY5MWU2OTdiNGRmNDA3Nzk2ZThhODdlY2I3NDNlNjM0ZWI5YmNhNWE5M2ZhMjRlOTNlOGI5NzI1IiwiLXFYeWdrZ1k5WV9MZDUwUWRqQm5nMTJMSVhScWtpNEVvdnVGX09KNkRtQSIsMTIuMDgwNTc1XSwibmFtZSI6IlRSQU5TRkVSIiwibW9kdWxlIjp7Im5hbWVzcGFjZSI6Im5fZTU5NTcyN2I2NTdmYmJiM2I4ZTM2MmEwNWE3YmI4ZDEyODY1YzFmZiIsIm5hbWUiOiJrYi1VU0RDIn0sIm1vZHVsZUhhc2giOiJmbEVMcjBNSjdkUS10bWJKcGR6Y0hhcWJuZlo0blJ2OXI0WjhXMTNUal9rIn0seyJwYXJhbXMiOlsiLXFYeWdrZ1k5WV9MZDUwUWRqQm5nMTJMSVhScWtpNEVvdnVGX09KNkRtQSIsIms6MDFiNjk3MDBmOTFlNjk3YjRkZjQwNzc5NmU4YTg3ZWNiNzQzZTYzNGViOWJjYTVhOTNmYTI0ZTkzZThiOTcyNSIsMjExNl0sIm5hbWUiOiJUUkFOU0ZFUiIsIm1vZHVsZSI6eyJuYW1lc3BhY2UiOm51bGwsIm5hbWUiOiJjb2luIn0sIm1vZHVsZUhhc2giOiJrbEZrckxmcHlMVy1NM3hqVlBTZHFYRU1neFBQSmliUnRfRDZxaUJ3czZzIn0seyJwYXJhbXMiOlsiY29pbjpuX2U1OTU3MjdiNjU3ZmJiYjNiOGUzNjJhMDVhN2JiOGQxMjg2NWMxZmYua2ItVVNEQyIseyJkZWNpbWFsIjoiMTQ5OTA5MC4zNTQ1MDgwMDE4MTYifSw4NTQ0Ljk0NTY1NV0sIm5hbWUiOiJVUERBVEUiLCJtb2R1bGUiOnsibmFtZXNwYWNlIjoia2FkZGV4IiwibmFtZSI6ImV4Y2hhbmdlIn0sIm1vZHVsZUhhc2giOiJjTlBqc3plSWVoMDBtbW5ZdWZjUk5MMS1Lbl9jWU90T1VzRkJOd2VqWGY4In0seyJwYXJhbXMiOlsiLXFYeWdrZ1k5WV9MZDUwUWRqQm5nMTJMSVhScWtpNEVvdnVGX09KNkRtQSIsIms6MDFiNjk3MDBmOTFlNjk3YjRkZjQwNzc5NmU4YTg3ZWNiNzQzZTYzNGViOWJjYTVhOTNmYTI0ZTkzZThiOTcyNSIsMTIuMDgwNTc1LHsicmVmU3BlYyI6W3sibmFtZXNwYWNlIjpudWxsLCJuYW1lIjoiZnVuZ2libGUtdjIifSx7Im5hbWVzcGFjZSI6Im5fZTU5NTcyN2I2NTdmYmJiM2I4ZTM2MmEwNWE3YmI4ZDEyODY1YzFmZiIsIm5hbWUiOiJyb3V0ZXItaWZhY2UifV0sInJlZk5hbWUiOnsibmFtZXNwYWNlIjoibl9lNTk1NzI3YjY1N2ZiYmIzYjhlMzYyYTA1YTdiYjhkMTI4NjVjMWZmIiwibmFtZSI6ImtiLVVTREMifX0sMjExNix7InJlZlNwZWMiOlt7Im5hbWVzcGFjZSI6bnVsbCwibmFtZSI6ImZ1bmdpYmxlLXYyIn0seyJuYW1lc3BhY2UiOm51bGwsIm5hbWUiOiJmdW5naWJsZS14Y2hhaW4tdjEifV0sInJlZk5hbWUiOnsibmFtZXNwYWNlIjpudWxsLCJuYW1lIjoiY29pbiJ9fV0sIm5hbWUiOiJTV0FQIiwibW9kdWxlIjp7Im5hbWVzcGFjZSI6ImthZGRleCIsIm5hbWUiOiJleGNoYW5nZSJ9LCJtb2R1bGVIYXNoIjoiY05QanN6ZUllaDAwbW1uWXVmY1JOTDEtS25fY1lPdE9Vc0ZCTndlalhmOCJ9LHsicGFyYW1zIjpbIms6MDFiNjk3MDBmOTFlNjk3YjRkZjQwNzc5NmU4YTg3ZWNiNzQzZTYzNGViOWJjYTVhOTNmYTI0ZTkzZThiOTcyNSIsIms6ZTdmNzEzMGYzNTlmYjFmOGM4Nzg3M2JmODU4YTBlOWNiYzNjMTA1OWY2MmFlNzE1ZWM3MmU3NjBiMDU1ZTlmMyIsMS45MTllLTVdLCJuYW1lIjoiVFJBTlNGRVIiLCJtb2R1bGUiOnsibmFtZXNwYWNlIjpudWxsLCJuYW1lIjoiY29pbiJ9LCJtb2R1bGVIYXNoIjoia2xGa3JMZnB5TFctTTN4alZQU2RxWEVNZ3hQUEppYlJ0X0Q2cWlCd3M2cyJ9XSwibWV0YURhdGEiOm51bGwsImNvbnRpbnVhdGlvbiI6bnVsbCwidHhJZCI6MTk5NTY4OTJ9',
    ],
  ],
  minerData:
    'eyJhY2NvdW50IjoiazplN2Y3MTMwZjM1OWZiMWY4Yzg3ODczYmY4NThhMGU5Y2JjM2MxMDU5ZjYyYWU3MTVlYzcyZTc2MGIwNTVlOWYzIiwicHJlZGljYXRlIjoia2V5cy1hbGwiLCJwdWJsaWMta2V5cyI6WyJlN2Y3MTMwZjM1OWZiMWY4Yzg3ODczYmY4NThhMGU5Y2JjM2MxMDU5ZjYyYWU3MTVlYzcyZTc2MGIwNTVlOWYzIl19',
  transactionsHash: 'zD-SiF2R8Yns77dRmfksuLDJpqiyFe3LfxtRuoEHZ9g',
  outputsHash: '8wrFVERkz-GW2aXfelwTi9NrlhgsIgXYDxynkJBKNJY',
  payloadHash: 'QduyMGfTvC2TQ7AMotgVDvqytfkxLV-Nh2MFgxOnwqc',
  coinbase:
    'eyJnYXMiOjAsInJlc3VsdCI6eyJzdGF0dXMiOiJzdWNjZXNzIiwiZGF0YSI6IldyaXRlIHN1Y2NlZWRlZCJ9LCJyZXFLZXkiOiJYMlpaYmpaNVUwaEdaemx0WjNobk1XVnJXbko1YVhrMk9YaG1aelowY20xbVNrSmZZMWRzZDBWWmF3IiwibG9ncyI6IkFCbDlOSDNuUHVodmN0aDlRdnFCQVA4WVlPaFFkdTRKN2JGRk1xTGl1VDAiLCJldmVudHMiOlt7InBhcmFtcyI6WyIiLCJrOmU3ZjcxMzBmMzU5ZmIxZjhjODc4NzNiZjg1OGEwZTljYmMzYzEwNTlmNjJhZTcxNWVjNzJlNzYwYjA1NWU5ZjMiLDAuOTAxNDM5XSwibmFtZSI6IlRSQU5TRkVSIiwibW9kdWxlIjp7Im5hbWVzcGFjZSI6bnVsbCwibmFtZSI6ImNvaW4ifSwibW9kdWxlSGFzaCI6ImtsRmtyTGZweUxXLU0zeGpWUFNkcVhFTWd4UFBKaWJSdF9ENnFpQndzNnMifV0sIm1ldGFEYXRhIjpudWxsLCJjb250aW51YXRpb24iOm51bGwsInR4SWQiOjE5OTU2ODc4fQ',
};

export const blockInfo = {
  hash: 'ifcAXdeRSJECYuRVc91HwBYrrnzjK5Mg5LJyJrWvPEc',
  parentHash: '_fYn6ySHFg9mgxg1ekZryiy69xfg6trmfJB_cWlwEYk',
  height: 7453499,
};

export const transactions = [
  {
    hash: 'xWoEII6LTmCeQA8Ah6aiuAsJni76cbo-tZMVCkyx7mA',
    cmd: '{"payload":{"exec":{"code":"(n_f6aa9328b19b8bf7e788603bd669dcf549e07575.bro-dex-core-BRO-kbUSDC-M.cancel-order 611366061696387035754)","data":{}}},"nonce":"kjs:nonce:1796149146704","signers":[{"pubKey":"7b9c8a048b89df9b3bc57d6e133381b094030c93fa3b1dfb3b653a42b0c1d50e","scheme":"ED25519","clist":[{"name":"coin.GAS","args":[]}]},{"pubKey":"117e1470f4641ad17c2bd1e84b5ed6bc50b79e1e451edf2bf6e3972083ebf3a9","scheme":"ED25519","clist":[{"name":"n_f6aa9328b19b8bf7e788603bd669dcf549e07575.bro-dex-core-BRO-kbUSDC-M.CANCEL-ORDER","args":[{"int":"611366061696387035754"}]}]}],"meta":{"gasLimit":5000,"gasPrice":1.1e-8,"sender":"k:7b9c8a048b89df9b3bc57d6e133381b094030c93fa3b1dfb3b653a42b0c1d50e","ttl":28800,"creationTime":1796149146,"chainId":"2"},"networkId":"mainnet01"}',
    sigs: [
      {
        sig: '88b0e32aaf336a23107dab34da2aaef362579f0e04c0aadf35fc78c8e3973e9c4b1894599dd7b386e7cf3694047df08415fa624badceee567aa43cfbbd49c107',
      },
      {
        sig: '310e2b9c716533ec576690905c06ab5b80fbf2c98a190ada096724c47479a9dcc2da9e06707ca1ac19ae76d03f2923ea03ad76c034287aa195022893d4d96a04',
      },
    ],
    status: 'success',
    gas: 749,
    txId: 19956880,
    events: [
      {
        name: 'TRANSFER',
        module: {
          namespace: 'n_582fed11af00dc626812cd7890bb88e72067f28c',
          name: 'bro',
        },
        moduleHash: 'bKvdA4fjD_APL9i5GgQF90y5DovlBO-mCc0SSYXQEq0',
        params: [
          'c:ojuwPnCvQG1m32oOKT9KAfEbugUREat0lde2FXpGLYw',
          'k:117e1470f4641ad17c2bd1e84b5ed6bc50b79e1e451edf2bf6e3972083ebf3a9',
          {
            decimal: '0.000132',
          },
        ],
      },
      {
        name: 'CANCEL-ORDER',
        module: {
          namespace: 'n_f6aa9328b19b8bf7e788603bd669dcf549e07575',
          name: 'bro-dex-core-BRO-kbUSDC-M',
        },
        moduleHash: 'NqJDFYM4joVQhFKrB2PevDRhhKGrHRperf8HsxOZCOQ',
        params: [
          {
            int: '611366061696387035754',
          },
        ],
      },
      {
        name: 'TRANSFER',
        module: {
          namespace: null,
          name: 'coin',
        },
        moduleHash: 'klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s',
        params: [
          'k:7b9c8a048b89df9b3bc57d6e133381b094030c93fa3b1dfb3b653a42b0c1d50e',
          'k:e7f7130f359fb1f8c87873bf858a0e9cbc3c1059f62ae715ec72e760b055e9f3',
          {
            decimal: '0.000008239',
          },
        ],
      },
    ],
  },
  {
    hash: 'io-OBJOZv8Eb1WyKk2wcYMyqj5VboUKXxBzdpVm7Abg',
    cmd: '{"networkId":"mainnet01","payload":{"exec":{"data":{"ks":{"keys":["f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf"],"pred":"keys-all"}},"code":"(coin.transfer-create \\"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15\\" \\"k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf\\" (read-keyset \\"ks\\") 50.144042)"}},"signers":[{"pubKey":"5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","scheme":"ED25519","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf",50.144042]}]}],"meta":{"creationTime":1796149146,"ttl":600,"gasLimit":1200,"chainId":"2","gasPrice":1e-7,"sender":"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15"},"nonce":"firmador-1796149161"}',
    sigs: [
      {
        sig: '1f1a78623643a23e14309a425433493838c690ebbc45917e706b8159d3e1ed87af8962793dd5698326c91201b3e0ef7f21637e626a26f3b98eb2dfb23123160a',
      },
    ],
    status: 'success',
    gas: 245,
    txId: 19956883,
    events: [
      {
        name: 'TRANSFER',
        module: {
          namespace: null,
          name: 'coin',
        },
        moduleHash: 'klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s',
        params: [
          'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
          'k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf',
          {
            decimal: '50.144042',
          },
        ],
      },
      {
        name: 'TRANSFER',
        module: {
          namespace: null,
          name: 'coin',
        },
        moduleHash: 'klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s',
        params: [
          'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
          'k:e7f7130f359fb1f8c87873bf858a0e9cbc3c1059f62ae715ec72e760b055e9f3',
          {
            decimal: '0.0000245',
          },
        ],
      },
    ],
  },
  {
    hash: 's1T0tcyAZvSd49akJ3MRldFaiwIMjr9Os7amndKMd8E',
    cmd: '{"networkId":"mainnet01","payload":{"exec":{"data":{"ks":{"keys":["1a5d8784761449de9fb74613832ec172e1ac7e1abad3683c6911bf05375fe0b6"],"pred":"keys-all"}},"code":"(coin.transfer-create \\"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15\\" \\"k:1a5d8784761449de9fb74613832ec172e1ac7e1abad3683c6911bf05375fe0b6\\" (read-keyset \\"ks\\") 55.635429)"}},"signers":[{"pubKey":"5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","scheme":"ED25519","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","k:1a5d8784761449de9fb74613832ec172e1ac7e1abad3683c6911bf05375fe0b6",55.635429]}]}],"meta":{"creationTime":1796149146,"ttl":600,"gasLimit":1200,"chainId":"2","gasPrice":1e-7,"sender":"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15"},"nonce":"firmador-1796149161"}',
    sigs: [
      {
        sig: 'c3f714b1ae19afdb2d884ca3603703152c0cb9445d4b9909bed524fa7607675c58af12ba4ac5e129191b68051778d70306a7f08755d0dff4f71c30d69fa03801',
      },
    ],
    status: 'success',
    gas: 245,
    txId: 19956886,
    events: [
      {
        name: 'TRANSFER',
        module: {
          namespace: null,
          name: 'coin',
        },
        moduleHash: 'klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s',
        params: [
          'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
          'k:1a5d8784761449de9fb74613832ec172e1ac7e1abad3683c6911bf05375fe0b6',
          {
            decimal: '55.635429',
          },
        ],
      },
      {
        name: 'TRANSFER',
        module: {
          namespace: null,
          name: 'coin',
        },
        moduleHash: 'klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s',
        params: [
          'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
          'k:e7f7130f359fb1f8c87873bf858a0e9cbc3c1059f62ae715ec72e760b055e9f3',
          {
            decimal: '0.0000245',
          },
        ],
      },
    ],
  },
  {
    hash: 'O1jYly1SGwI8GNu6SAPAdOUwgm9UqoHs0yWk1JUItkc',
    cmd: '{"networkId":"mainnet01","payload":{"exec":{"data":{"ks":{"keys":["405169acd8993b6f29b0b2f0c607b26921c58281ab826d0a55977e508ca8457b"],"pred":"keys-all"}},"code":"(coin.transfer-create \\"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15\\" \\"k:405169acd8993b6f29b0b2f0c607b26921c58281ab826d0a55977e508ca8457b\\" (read-keyset \\"ks\\") 55.872178)"}},"signers":[{"pubKey":"5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","scheme":"ED25519","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","k:405169acd8993b6f29b0b2f0c607b26921c58281ab826d0a55977e508ca8457b",55.872178]}]}],"meta":{"creationTime":1796149145,"ttl":600,"gasLimit":1200,"chainId":"2","gasPrice":1e-7,"sender":"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15"},"nonce":"firmador-1796149160"}',
    sigs: [
      {
        sig: 'dea857b517340e98cf94bcb5c402701efa84a0756f2ab67d5a2cab39165efd20a0c088428420014b10786b33a77cb820b00be3b81eb9db9c05e76e15b5ca000b',
      },
    ],
    status: 'success',
    gas: 245,
    txId: 19956889,
    events: [
      {
        name: 'TRANSFER',
        module: {
          namespace: null,
          name: 'coin',
        },
        moduleHash: 'klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s',
        params: [
          'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
          'k:405169acd8993b6f29b0b2f0c607b26921c58281ab826d0a55977e508ca8457b',
          {
            decimal: '55.872178',
          },
        ],
      },
      {
        name: 'TRANSFER',
        module: {
          namespace: null,
          name: 'coin',
        },
        moduleHash: 'klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s',
        params: [
          'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
          'k:e7f7130f359fb1f8c87873bf858a0e9cbc3c1059f62ae715ec72e760b055e9f3',
          {
            decimal: '0.0000245',
          },
        ],
      },
    ],
  },
  {
    hash: 'L6eTqQN-7LzqgHjYeiCQ0NWe4jOUOC-8i7-6QrJ2kus',
    cmd: '{"networkId": "mainnet01", "payload": {"exec": {"data": {"k": ["01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725"]}, "code": "(kaddex.exchange.swap-exact-out 2116.0 12.104784 [n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC coin] \\"k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725\\" \\"k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725\\" (read-keyset \\"k\\"))"}}, "signers": [{"scheme": "ED25519", "pubKey": "01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725", "addr": "01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725", "clist": [{"name": "coin.GAS", "args": []}, {"name": "n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC.TRANSFER", "args": ["k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725", "-qXygkgY9Y_Ld50QdjBng12LIXRqki4EovuF_OJ6DmA", 12.104784]}]}], "meta": {"chainId": "2", "sender": "k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725", "gasLimit": 2600, "gasPrice": 1e-08, "ttl": 43200, "creationTime": 1796149147}, "nonce": "2026-12-01 18:19:17.312080"}',
    sigs: [
      {
        sig: '39a2f3ed102aa58b8c5bcb1f2efe237e7725f912aff8753e1e6e1c1d977734cf30d0774c43e39b866368828f0eb1d70abfd1bad2b72d534f43143d1419e8340c',
      },
    ],
    status: 'success',
    gas: 1919,
    txId: 19956892,
    events: [
      {
        name: 'TRANSFER',
        module: {
          namespace: 'n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff',
          name: 'kb-USDC',
        },
        moduleHash: 'flELr0MJ7dQ-tmbJpdzcHaqbnfZ4nRv9r4Z8W13Tj_k',
        params: [
          'k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725',
          '-qXygkgY9Y_Ld50QdjBng12LIXRqki4EovuF_OJ6DmA',
          {
            decimal: '12.080575',
          },
        ],
      },
      {
        name: 'TRANSFER',
        module: {
          namespace: null,
          name: 'coin',
        },
        moduleHash: 'klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s',
        params: [
          '-qXygkgY9Y_Ld50QdjBng12LIXRqki4EovuF_OJ6DmA',
          'k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725',
          {
            decimal: '2116',
          },
        ],
      },
      {
        name: 'UPDATE',
        module: {
          namespace: 'kaddex',
          name: 'exchange',
        },
        moduleHash: 'cNPjszeIeh00mmnYufcRNL1-Kn_cYOtOUsFBNwejXf8',
        params: [
          'coin:n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC',
          {
            decimal: '1499090.354508001816',
          },
          {
            decimal: '8544.945655',
          },
        ],
      },
      {
        name: 'SWAP',
        module: {
          namespace: 'kaddex',
          name: 'exchange',
        },
        moduleHash: 'cNPjszeIeh00mmnYufcRNL1-Kn_cYOtOUsFBNwejXf8',
        params: [
          '-qXygkgY9Y_Ld50QdjBng12LIXRqki4EovuF_OJ6DmA',
          'k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725',
          {
            decimal: '12.080575',
          },
          {
            refSpec: [
              {
                namespace: null,
                name: 'fungible-v2',
              },
              {
                namespace: 'n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff',
                name: 'router-iface',
              },
            ],
            refName: {
              namespace: 'n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff',
              name: 'kb-USDC',
            },
          },
          {
            decimal: '2116',
          },
          {
            refSpec: [
              {
                namespace: null,
                name: 'fungible-v2',
              },
              {
                namespace: null,
                name: 'fungible-xchain-v1',
              },
            ],
            refName: {
              namespace: null,
              name: 'coin',
            },
          },
        ],
      },
      {
        name: 'TRANSFER',
        module: {
          namespace: null,
          name: 'coin',
        },
        moduleHash: 'klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s',
        params: [
          'k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725',
          'k:e7f7130f359fb1f8c87873bf858a0e9cbc3c1059f62ae715ec72e760b055e9f3',
          {
            decimal: '0.00001919',
          },
        ],
      },
    ],
  },
];

// POST /chain/2/pact/api/v1/poll (response bodies as text)
export const pollSuccessResponse =
  '{"io-OBJOZv8Eb1WyKk2wcYMyqj5VboUKXxBzdpVm7Abg":{"gas":245,"result":{"status":"success","data":"Write succeeded"},"reqKey":"io-OBJOZv8Eb1WyKk2wcYMyqj5VboUKXxBzdpVm7Abg","logs":"FFmJOgIrRH5Qx4c9PW-fP5jXtTnrluIa7yv3OIAiqrY","events":[{"params":["k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf",50.144042],"name":"TRANSFER","module":{"namespace":null,"name":"coin"},"moduleHash":"klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s"},{"params":["k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","k:e7f7130f359fb1f8c87873bf858a0e9cbc3c1059f62ae715ec72e760b055e9f3",2.45e-5],"name":"TRANSFER","module":{"namespace":null,"name":"coin"},"moduleHash":"klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s"}],"metaData":{"blockHash":"ifcAXdeRSJECYuRVc91HwBYrrnzjK5Mg5LJyJrWvPEc","blockHeight":7453499,"blockTime":1796149175629954,"prevBlockHash":"_fYn6ySHFg9mgxg1ekZryiy69xfg6trmfJB_cWlwEYk"},"continuation":null,"txId":19956883}}';
export const pollFailedResponse =
  '{"LBz95q_OWOiFIjHEv11VSl6VCcZVGwSv91MS7NukzG0":{"gas":750,"result":{"status":"failure","error":{"callStack":[],"type":"EvalError","message":"Requested defpact execution already completed for defpact id: E_GI5aZd-wxO9Vdr28dm...","info":"<toplevel>:0"}},"reqKey":"LBz95q_OWOiFIjHEv11VSl6VCcZVGwSv91MS7NukzG0","logs":"L5DsS6eB_arwTUupvJLrNmYq9fTVrA8Hy2Pm-IsUqZM","events":[{"params":["kadena-xchain-gas","k:e7f7130f359fb1f8c87873bf858a0e9cbc3c1059f62ae715ec72e760b055e9f3",7.5e-6],"name":"TRANSFER","module":{"namespace":null,"name":"coin"},"moduleHash":"klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s"}],"metaData":{"blockHash":"IoUr1a-ZhxpvH_V14MqnIdjzkYMovWTfhmzP2FGdNMM","blockHeight":7453444,"blockTime":1796147391122742,"prevBlockHash":"j3wa8MBFyMYVcm7lr0w2kKP4b0I6WRLBnVTRj6j9-mM"},"continuation":null,"txId":null}}';
export const pollUnknownResponse = '{}';

// POST /chain/2/pact/api/v1/local (response bodies as text)
// balance of KDA: 69035.583992430000 (given as text by the node)
export const localKdaBalanceResponse =
  '{"gas":16,"result":{"status":"success","data":{"balance":{"decimal":"69035.583992430000"},"precision":{"int":12}}},"reqKey":"cB4TQQsUA9l78cMSVmLbJUXuWIBt3TcpD7k6HKUn2Y4","logs":"DldRwCblQ7Loqy6wYJnaodHl30d3j3eH-qtFzfEv46g","metaData":{"blockHeight":7459354,"blockTime":1796324788133000,"prevBlockHash":"qqm7Hgdd8YJBwC3XN3kpDq4ruf0YwcD3Yw_HRJhOjOI","publicMeta":{"chainId":"2","creationTime":1796324731,"gasLimit":100000,"gasPrice":1.0e-8,"sender":"","ttl":600}},"continuation":null,"txId":19993017}';
export const localKdaMissingAccountResponse =
  '{"gas":100000,"result":{"status":"failure","error":{"callStack":[],"type":"TxFailure","message":"No value found in table coin_coin-table for key: k:abababab...","info":"coin.get-balance.{klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s}:0"}},"reqKey":"GIi5cCy5UmrXj0vQat-TZKjGvBEFi9B-Oz-E7xtVws0","logs":null,"metaData":null,"continuation":null,"txId":null}';
// balance of kb-USDC: 265.581961 (given as number by the node)
export const localTokenBalanceResponse =
  '{"gas":25,"result":{"status":"success","data":{"balance":265.581961,"precision":{"int":6}}},"reqKey":"r06dqvPsubjMhrCVGTk-SyHuodnSvPDUEv5Bc3X1KAo","logs":"DldRwCblQ7Loqy6wYJnaodHl30d3j3eH-qtFzfEv46g","metaData":{"blockHeight":7459354,"blockTime":1796324788133000,"prevBlockHash":"qqm7Hgdd8YJBwC3XN3kpDq4ruf0YwcD3Yw_HRJhOjOI","publicMeta":{"chainId":"2","creationTime":1796324732,"gasLimit":100000,"gasPrice":1.0e-8,"sender":"","ttl":600}},"continuation":null,"txId":19993017}';
export const localTokenMissingAccountResponse =
  '{"gas":100000,"result":{"status":"failure","error":{"callStack":[],"type":"TxFailure","message":"No value found in table n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC_accounts for key: k:abababab...","info":"n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC.get-balance.{flELr0MJ7dQ-tmbJpdzcHaqbnfZ4nRv9r4Z8W13Tj_k}:393"}},"reqKey":"bO2I0mrMcXeI2ksFVt14ZJsOj598eQHADGAjD9Kv19o","logs":null,"metaData":null,"continuation":null,"txId":null}';
export const localUnknownModuleResponse =
  '{"gas":100000,"result":{"status":"failure","error":{"callStack":[],"type":"EvalError","message":"Module free.nope has no such member: get-balance","info":"<toplevel>:0"}},"reqKey":"czT0F4zqq55s5BnCZ7rjwzB2A-KU5Lu5aDSks3xxG6c","logs":null,"metaData":null,"continuation":null,"txId":null}';
export const localPrecisionResponse =
  '{"gas":1,"result":{"status":"success","data":{"int":6}},"reqKey":"nZCMIDkHy-pKoghE2L-izD1NtScTKkOC7N1LIqjkMfc","logs":"DldRwCblQ7Loqy6wYJnaodHl30d3j3eH-qtFzfEv46g","metaData":{"blockHeight":7459354,"blockTime":1796324788133000,"prevBlockHash":"qqm7Hgdd8YJBwC3XN3kpDq4ruf0YwcD3Yw_HRJhOjOI","publicMeta":{"chainId":"2","creationTime":1796324733,"gasLimit":100000,"gasPrice":1.0e-8,"sender":"","ttl":600}},"continuation":null,"txId":19993017}';

// the block of the failed transaction (height 7453444), as a node returns a
// header by default: the binary header in base64url
export const failedBlockHeaderResponse =
  'AQAAAAAAAAA2TTYnlmEGAI98GvDARcjGFXJu5a9MNpCj-G9COlkSwZ1U0Y-o_fpjAwAHAAAALfIlMSyfkRnd5leCnyy6L2VXg6LnwVqqv2V2sv7D1vwMAAAAQ9MyrIiXhcN33XfulU_FF104pWGfoIvEaOUM1ZIYqoMRAAAAXyE_6V-0RVeCE4OCsiXpwJlaeCPrIyM2iAoMsY2qud4kKLSRtRwO7FLyMajUdSRJ9_D1iipoMPjqAgAAAAAAAFvZCtGypHO3txz7ES3z0yw1DTem6Q1ymECxLkPe4L4IAgAAALcA5f79B3g_hFwCAAAAAAAAAAAAAAAAAAAAAAAAAAAABLtxAAAAAAAFAAAAzsNQHZZhBgBvSTlbe7soPiKFK9WvmYcabx_1deDKpyHY85GDKL1k34Zsz9hRnTTD';
export const failedBranchResponse = {
  limit: 1,
  items: [failedBlockHeaderResponse],
  next: null,
};

// the poll result of the mined transaction, as a node would give it for a
// block that is no longer on the canonical chain
export const pollOrphanedResponse = pollSuccessResponse
  .replace(`"blockHash":"${blockHash}"`, `"blockHash":"${orphanBlockHash}"`)
  .replace(`"blockHeight":${blockHeight}`, '"blockHeight":7451096');
// the same result with a height that is not the height of its block
export const pollWrongHeightResponse = pollSuccessResponse.replace(
  `"blockHeight":${blockHeight}`,
  `"blockHeight":${blockHeight + 1}`,
);
