# @rosen-chains/kadena-chainweb

## Table of contents

- [Introduction](#introduction)
- [Installation](#installation)

## Introduction

A package to be used as network api provider for @rosen-chains/kadena package using the Chainweb node API.

Blocks are accepted only if they are on the branch that ends at the node's current cut, so a lock transaction in an orphaned block is never verified. Decimal amounts are read without floating point. The node's mempool is not used.

## Installation

npm:

```sh
npm i @rosen-chains/kadena-chainweb
```

yarn:

```sh
yarn add @rosen-chains/kadena-chainweb
```
