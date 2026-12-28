# Deployments

Arc testnet, chain id 5042002. Addresses are also in `5042002.json`.

| Contract | Address |
| --- | --- |
| PaircConfig | `0x16e0e519f7359Ad4F7E3A055d6FDbe6EDc4452F0` |
| PaircReputation | `0x9a3EB1D6A939DFA90d7c48dAfEBEBD315206D57E` |
| IntroEscrow | `0xA5d5e52904f147e8D5b832Fcf31DF77a25F7Afba` |
| BountyEscrow | `0x83d7e03f907f97aD0e2Eba8f1120a1933F79B00D` |

PaircConfig is unchanged. The previous reputation recorder is locked to the legacy IntroEscrow.

## Legacy

| Contract | Address |
| --- | --- |
| PaircReputation | `0x7203c57fCc628313C048b9cd757582b5fA3f8FB9` |
| IntroEscrow | `0x93C4fbDeE9e14ADd647c5dF92979B468386BbB48` |
| BountyEscrow | `0xdbe96045b571edB19AAb28e33E1297093c2BEc51` |

The deployer private key is stored only in the gitignored file `.deployer-key`.
