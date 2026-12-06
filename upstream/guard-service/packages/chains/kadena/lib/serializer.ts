import {
  DeserializationError,
  SerializationError,
} from '@rosen-chains/abstract-chain';

import { KadenaCommand } from './types';

class Serializer {
  /**
   * converts a command to bytearray (JSON with fixed key order)
   * @param command
   * @returns bytearray representation of the command
   */
  static serialize = (command: KadenaCommand): Uint8Array => {
    try {
      return Uint8Array.from(
        Buffer.from(
          JSON.stringify({
            cmd: command.cmd,
            hash: command.hash,
            sigs: command.sigs.map((signature) => ({ sig: signature.sig })),
          }),
          'utf-8',
        ),
      );
    } catch (error) {
      throw new SerializationError(`${error}`);
    }
  };

  /**
   * converts bytearray representation of a command to the command
   * @param txBytes bytearray representation of the command
   * @returns the command
   */
  static deserialize = (txBytes: Uint8Array): KadenaCommand => {
    try {
      const command: unknown = JSON.parse(
        Buffer.from(txBytes).toString('utf-8'),
      );
      if (typeof command !== 'object' || command === null)
        throw new Error(`unexpected format`);
      const { cmd, hash, sigs } = command as Record<string, unknown>;
      if (
        typeof cmd !== 'string' ||
        typeof hash !== 'string' ||
        !Array.isArray(sigs)
      )
        throw new Error(`unexpected format`);
      return {
        cmd: cmd,
        hash: hash,
        sigs: sigs.map((signature: unknown) => {
          const sig = (signature as Record<string, unknown> | null)?.sig;
          if (typeof sig !== 'string') throw new Error(`unexpected signature`);
          return { sig: sig };
        }),
      };
    } catch (error) {
      throw new DeserializationError(`${error}`);
    }
  };
}

export default Serializer;
