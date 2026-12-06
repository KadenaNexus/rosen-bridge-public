# @rosen-bridge/address-codec-kadena

## Table of contents

- [Introduction](#introduction)
- [Installation](#installation)

## Introduction

A Typescript package for encoding and decoding of Kadena addresses in Rosen bridge

Only single-key accounts (`k:` followed by a 64-character lowercase hex ed25519 public key) are supported. The encoded form is the 32-byte public key in hex.

## Installation

npm:

```sh
npm i @rosen-bridge/address-codec-kadena
```

yarn:

```sh
yarn add @rosen-bridge/address-codec-kadena
```
