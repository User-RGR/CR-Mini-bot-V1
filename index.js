const { default: makeWASocket, useMultiFileAuthState, Browsers } = require('@whiskeysockets/baileys')
const pino = require('pino')
const path = require('path')
const express = require('express')
const app = express()
const port = process.env.PORT || 3000

app.use(express.json())

let sock = null

async function getSocket() {
    if (!sock) {
        const { state, saveCreds } = await useMultiFileAuthState('./session')
        sock = makeWASocket({
            auth: state,
            logger: pino({ level: 'silent' }),
            printQRInTerminal: false,
            browser: Browsers.macOS('Desktop')
        })
        sock.ev.on('creds.update', saveCreds)
        
        sock.ev.on('connection.update', (update) => {
            if (update.connection === 'open') {
                console.log('✅ Bot Connected!')
                try { require('./pair')(sock) } catch {}
            }
        })
    }
    return sock
}

app.post('/pair', async (req, res) => {
    const { number } = req.body
    if (!number) return res.status(400).json({ success: false, error: 'Number required' })

    try {
        const sock = await getSocket()
        const cleanNumber = number.replace(/[^0-9]/g, '')

        if (sock.authState.creds.registered) {
            return res.json({ success: false, error: 'Already paired' })
        }

        await new Promise(resolve => setTimeout(resolve, 2000))
        const code = await sock.requestPairingCode(cleanNumber)
        return res.json({ success: true, code })
    } catch (err) {
        console.log('Pair Error:', err)
        return res.status(500).json({ success: false, error: err.message })
    }
})

// ඔයාගේ CR Bot Pair HTML එක main folder එකෙන් serve කරනවා
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'))
})

app.listen(port, async () => {
    console.log(`Server running on port ${port}`)
    await getSocket()
})