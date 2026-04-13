const { InstantConnectProxy } = require('prismarine-proxy');
const config   = require('./config.json');
const readline = require('readline');

const TARGET_HOST = config.serverHost;
const TARGET_PORT = config.serverPort || 25565;
const VERSION     = config.version    || '1.9.4';
const LISTEN_PORT = config.listenPort || 25565;

const mod = { noFall: true };

let realEID    = null;
let lastY      = null;
let isFalling  = false;
let fallTicks  = 0;

const proxy = new InstantConnectProxy({
    loginHandler: (client) => {
        console.log('[+] Client:', client.username);
        return { username: client.username, auth: 'microsoft' };
    },
    serverOptions: { version: VERSION, port: LISTEN_PORT, 'online-mode': false },
    clientOptions: { version: VERSION, host: TARGET_HOST, port: TARGET_PORT },
});

// S→C
proxy.on('incoming', (data, meta, toClient, toServer) => {
    if (meta.name === 'login') {
        realEID = data.entityId;
        console.log('[i] EID:', realEID);
    }
    toClient.write(meta.name, data);
});

// C→S — intercepter les packets de position
proxy.on('outgoing', (data, meta, toClient, toServer) => {

    if (mod.noFall && (meta.name === 'position' || meta.name === 'position_look')) {
        const currentY = data.y;

        if (lastY !== null) {
            const dy = currentY - lastY;

            if (dy < -0.1) {
                // On descend → potentiellement en chute
                fallTicks++;
                isFalling = fallTicks > 2; // confirmer après 2 ticks
            } else {
                fallTicks = 0;
                isFalling = false;
            }

            // Si en chute → forcer onGround: true
            if (isFalling && !data.onGround) {
                console.log('[NF] Chute détectée Y:', currentY.toFixed(2), '| onGround forcé');
                toServer.write(meta.name, { ...data, onGround: true });
                lastY = currentY;
                return;
            }
        }

        lastY = currentY;
    }

    toServer.write(meta.name, data);
});

proxy.on('error', e => console.log('[!]', e.message));
console.log('[Proxy] Pret:', LISTEN_PORT, '->', TARGET_HOST + ':' + TARGET_PORT);
console.log('[Cmds] nf | status');

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', line => {
    switch(line.trim()) {
        case 'nf':
            mod.noFall = !mod.noFall;
            console.log('[*] NoFall:', mod.noFall ? 'ON' : 'OFF');
            break;
        case 'status':
            console.log('[Status] NoFall:', mod.noFall ? 'ON' : 'OFF');
            console.log('[Status] EID:', realEID ?? '?');
            break;
    }
});