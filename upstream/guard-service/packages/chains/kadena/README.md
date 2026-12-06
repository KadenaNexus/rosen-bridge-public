# @rosen-chains/kadena

## Table of contents

- [Introduction](#introduction)
- [Installation](#installation)

## Introduction

This project contains the Kadena chain for Rosen-bridge.

A payment is a single Kadena command with one `transfer-create` per asset. The command is always built in one fixed form, and a command is accepted only if rebuilding it from its own fields gives exactly the same text. Kadena has no account sequence number: commands are made distinct by their nonce (which carries the event id) and creation time, and a command that is not mined within its time to live can never be mined.

## Installation

npm:

```sh
npm i @rosen-chains/kadena
```

yarn:

```sh
yarn add @rosen-chains/kadena
```
