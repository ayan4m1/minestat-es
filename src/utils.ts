import { connect } from 'net';

import { QueryProtocol } from './protocol';
import { isCompletePacket } from './packetUtils';
import { LegacyQueryProtocol } from './legacyProtocol';
import { ModernQueryProtocol } from './modernProtocol';
import { QueryProtocols, ServerInfo } from './types';

export const prefixWith = (base: string, prefix: string): string =>
  `${base.startsWith(prefix) ? '' : prefix}${base}`;

export const getPingMs = (startTime: number): number =>
  performance.now() - startTime;

export const getResolver = (
  address: string,
  port: number,
  queryProtocol: QueryProtocols = QueryProtocols.Legacy,
  timeout: number = 5000,
  ping: boolean = false
): Promise<ServerInfo> =>
  new Promise((resolve, reject) => {
    // guard against any exceptions that might occur
    try {
      let protocol: QueryProtocol | null = null,
        startTime: number = 0,
        serverInfo: ServerInfo | null = null,
        received: Buffer = Buffer.alloc(0);

      // instantiate appropriate protocol handler
      switch (queryProtocol) {
        case QueryProtocols.Legacy:
          protocol = new LegacyQueryProtocol();
          break;
        case QueryProtocols.Modern:
          protocol = new ModernQueryProtocol();
      }

      const resolveOffline = (error?: Error) =>
        resolve({ online: false, error });
      const client = connect(port, address, () => {
        // start timing now if we are using legacy protocol
        if (protocol instanceof LegacyQueryProtocol) {
          startTime = performance.now();
        }

        // write the handshake packet
        client.write(protocol.handshakePacket(address, port));
      });

      // set client event handlers
      client.setTimeout(timeout, () => {
        client.end();
        resolveOffline();
      });
      client.on('error', (error) => {
        client.end();
        resolveOffline(error);
      });
      client.on('end', () => {
        // server hung up before sending a complete status packet
        if (!serverInfo) {
          resolve(protocol.parse(received));
        }
      });
      client.on('data', (raw) => {
        if (protocol instanceof LegacyQueryProtocol) {
          // if legacy protocol, we have ping and response already
          const pingMs = getPingMs(startTime);

          client.end();
          resolve({ ...protocol.parse(raw), pingMs });
          return;
        }

        if (serverInfo) {
          // we have received the ping response packet, return our result
          const pingMs = getPingMs(startTime);

          client.end();
          resolve({ ...serverInfo, pingMs });
          return;
        }

        // the status response may be split across several chunks
        received = Buffer.concat([received, raw]);

        if (!isCompletePacket(received)) {
          return;
        }

        if (ping) {
          // if modern and pinging, we need to send the ping request packet
          serverInfo = protocol.parse(received);
          startTime = performance.now();
          client.write(protocol.pingPacket(), () => {
            client.on('close', () => {
              const pingMs = getPingMs(startTime);

              client.end();
              resolve({ online: true, ...serverInfo, pingMs });
            });
          });
        } else {
          // modern protocol but no ping requested, parse response and return
          client.end();
          resolve(protocol.parse(received));
        }
      });
    } catch (error) {
      reject(error);
    }
  });
