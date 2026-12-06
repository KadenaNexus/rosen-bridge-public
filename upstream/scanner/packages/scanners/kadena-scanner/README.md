# @rosen-bridge/kadena-scanner

## Table of contents

- [Introduction](#introduction)
- [Installation](#installation)

## Introduction

A Kadena blockchain scanner based on the Chainweb node API

Kadena consists of several parallel chains. A scanner instance follows one of them, selected by `chainId`. Blocks are always read from the branch that ends at the node's current cut, so orphaned blocks are never returned. Decimal amounts in transaction results are parsed without floating point and returned as strings.

## Installation

npm:

```sh
npm i @rosen-bridge/kadena-scanner
```

yarn:

```sh
yarn add @rosen-bridge/kadena-scanner
```
