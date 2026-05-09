const config = require('./config');
const moment = require('moment-timezone');
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const yts = require('yt-search');
const ytdl = require('@distube/ytdl-core');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const OpenAI = require('openai'); // npm i openai

// API KEY දාන්න
const openai = new OpenAI({ apiKey: process.env.OPENAI_KEY || 'sk-xxx' });

module.exports = (sock) => {
    const prefix = config.prefix || '.';
    global.tiktokSearch = global.tiktokSearch || {};
    global.aiChat = global.aiChat || {}; // AI conversation memory

    sock.ev.on('messages.upsert', async (m) => {
        try {
            const msg = m.messages[0];
            if (!msg.message || msg.key.fromMe) return;

            const from = msg.key.remoteJid;
            const type = Object.keys(msg.message)[0];
            const body = type === 'conversation'? msg.message.conversation :
                         type === 'extendedTextMessage'? msg.message.extendedTextMessage.text :
                         type === 'imageMessage'? msg.message.imageMessage.caption :
                         type === 'videoMessage'? msg.message.videoMessage.caption : '';

            const isCmd = body.startsWith(prefix);
            const command = isCmd? body.slice(prefix.length).split(' ')[0].toLowerCase() : '';
            const args = body.trim().split(/ +/).slice(1);
            const q = args.join(' ');
            const sender = msg.key.participant || msg.key.remoteJid;
            const isGroup = from.endsWith('@g.us');
            const isOwner = sender.replace(/@.+/, '') === config.ownerNumber;

            const reply = (text) => {
                sock.sendMessage(from, { text: text }, { quoted: msg });
            };

            // --- COMMANDS --- //
            switch (command) {
                case 'menu': {
                    const uptime = process.uptime();
                    const hours = Math.floor(uptime / 3600);
                    const minutes = Math.floor((uptime % 3600) / 60);
                    let menuText = `*╭─「 ${config.botName} 」*\n`;
                    menuText += `** 👑 Owner: ${config.ownerName}\n`;
                    menuText += `*│* ⏰ Time: ${moment().tz(config.timezone).format('HH:mm:ss')}\n`;
                    menuText += `*│* 📍 Prefix: [ ${prefix} ]\n`;
                    menuText += `*│* 🟢 Uptime: ${hours}h ${minutes}m\n`;
                    menuText += `*╰───────────────*\n\n`;
                    menuText += `*📍 MAIN*\n`;
                    menuText += `*│* ${prefix}ping - Speed test\n`;
                    menuText += `*│* ${prefix}owner - Owner contact\n`;
                    menuText += `*│* ${prefix}pair - Pair code guide\n\n`;
                    menuText += `*🤖 AI TOOLS*\n`;
                    menuText += `*│* ${prefix}ai - ChatGPT එකෙන් අහන්න\n`;
                    menuText += `*│* ${prefix}code - Code ලියවගන්න\n`;
                    menuText += `*│* ${prefix}img - AI image gen\n`;
                    menuText += `*│* ${prefix}reset - AI memory clear\n\n`;
                    menuText += `*🛠️ TOOLS*\n`;
                    menuText += `*│* ${prefix}catbox - Upload to Catbox.moe\n\n`;
                    menuText += `*🎵 MEDIA*\n`;
                    menuText += `*│* ${prefix}ts - TikTok Search\n`;
                    menuText += `*│* ${prefix}ttdl - TikTok Download\n`;
                    menuText += `*│* ${prefix}song - YouTube to MP3\n`;
                    menuText += `*╰───────────────*\n`;
                    menuText += `*`CR Mini Bot By Rehan And Chatumina 👻`*`;

                    await sock.sendMessage(from, {
                        image: { url: config.thumb },
                        caption: menuText
                    }, { quoted: msg });
                    break;
                }

                // 🤖 AI COMMANDS
                case 'ai':
                case 'gpt':
                case 'ask': {
                    if (!q) return reply(`*Usage:* ${prefix}ai <question>\n\n*Example:* ${prefix}ai explain quantum physics sinhala`);

                    let waitMsg = await sock.sendMessage(from, { text: '🤖 *Thinking...*' }, { quoted: msg });

                    try {
                        // Memory per user
                        if (!global.aiChat[sender]) global.aiChat[sender] = [];
                        global.aiChat[sender].push({ role: 'user', content: q });

                        // Keep last 10 messages only
                        if (global.aiChat[sender].length > 10) global.aiChat[sender] = global.aiChat[sender].slice(-10);

                        const res = await openai.chat.completions.create({
                            model: 'gpt-4o-mini',
                            messages: [
                                { role: 'system', content: 'You are Tech Hub AI. Answer in Sinhala if user asks in Sinhala. Be helpful, friendly, brief. You are a WhatsApp bot assistant.' },
                               ...global.aiChat[sender]
                            ],
                            max_tokens: 800
                        });

                        const answer = res.choices[0].message.content;
                        global.aiChat[sender].push({ role: 'assistant', content: answer });

                        await sock.sendMessage(from, {
                            text: answer,
                            edit: waitMsg.key
                        });

                    } catch (err) {
                        console.log('AI Error:', err.message);
                        await sock.sendMessage(from, {
                            text: `❌ *AI Error*\n\n${err.message.includes('API')? 'API key අවුල් හෝ limit ඉවරයි' : 'Try again later'}`,
                            edit: waitMsg.key
                        });
                    }
                    break;
                }

                case 'code': {
                    if (!q) return reply(`*Usage:* ${prefix}code <what to code>\n\n*Example:* ${prefix}code python calculator`);

                    let waitMsg = await sock.sendMessage(from, { text: '💻 *Coding...*' }, { quoted: msg });

                    try {
                        const res = await openai.chat.completions.create({
                            model: 'gpt-4o-mini',
                            messages: [
                                { role: 'system', content: 'You are a coding assistant. Give clean code with brief explanation. Use markdown code blocks.' },
                                { role: 'user', content: q }
                            ],
                            max_tokens: 1500
                        });

                        await sock.sendMessage(from, {
                            text: res.choices[0].message.content,
                            edit: waitMsg.key
                        });

                    } catch (err) {
                        await sock.sendMessage(from, {
                            text: `❌ *Error:* ${err.message}`,
                            edit: waitMsg.key
                        });
                    }
                    break;
                }

                case 'img':
                case 'imagine':
                case 'draw': {
                    if (!q) return reply(`*Usage:* ${prefix}img <prompt>\n\n*Example:* ${prefix}img sri lankan lion logo`);

                    let waitMsg = await sock.sendMessage(from, { text: '🎨 *Generating image...*' }, { quoted: msg });

                    try {
                        const res = await openai.images.generate({
                            model: 'dall-e-3',
                            prompt: q,
                            n: 1,
                            size: '1024x1024'
                        });

                        await sock.sendMessage(from, {
                            image: { url: res.data[0].url },
                            caption: `*Prompt:* ${q}\n\n_Powered by DALL-E 3_`,
                            edit: waitMsg.key
                        });

                    } catch (err) {
                        await sock.sendMessage(from, {
                            text: `❌ *Image Gen Failed*\n\n${err.message.includes('billing')? 'API billing enable කරන්න' : 'Try different prompt'}`,
                            edit: waitMsg.key
                        });
                    }
                    break;
                }

                case 'reset':
                case 'clear': {
                    delete global.aiChat[sender];
                    reply('✅ *AI Memory Cleared*\n\nදැන් අලුතින් chat කරන්න පුලුවන්');
                    break;
                }

                case 'ping': {
                    const start = Date.now();
                    let pong = await sock.sendMessage(from, { text: 'Testing speed...' }, { quoted: msg });
                    const end = Date.now();
                    await sock.sendMessage(from, {
                        text: `*Pong!* 🏓\nResponse: ${end - start}ms\nStatus: Stable ✅`,
                        edit: pong.key
                    });
                    break;
                }

                case 'owner': {
                    await sock.sendMessage(from, {
                        contacts: {
                            displayName: config.ownerName,
                            contacts: [{ vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:${config.ownerName}\nORG:Tech Hub;\nTEL;type=CELL;type=VOICE;waid=${config.ownerNumber}:+${config.ownerNumber}\nEND:VCARD` }]
                        }
                    }, { quoted: msg });
                    break;
                }

                case 'pair': {
                    const webUrl = `https://${process.env.RENDER_EXTERNAL_HOSTNAME || 'your-app.onrender.com'}`;
                    reply(`*📱 Device Pair කරන විදිය*\n\n1. මේ link එකට යන්න: ${webUrl}\n2. WhatsApp Number එක type කරන්න: 9476xxxxxxx\n3. \`Get Code\` ඔබන්න\n4. WhatsApp → Linked Devices → Link with phone number\n5. Code එක ගහන්න\n\n*Note:* Code එක විනාඩි 2යි වලංගු\nClick කරාම copy වෙනවා ✅`);
                    break;
                }

                case 'catbox': {
                    if (!msg.message.extendedTextMessage?.contextInfo?.quotedMessage) {
                        return reply(`*Usage:* Image/Video/Audio/Document එකකට reply කරලා ${prefix}catbox ගහන්න\n\n_Example:.catbox_`);
                    }

                    const quotedMsg = msg.message.extendedTextMessage.contextInfo.quotedMessage;
                    const quotedType = Object.keys(quotedMsg)[0];

                    if (!['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'].includes(quotedType)) {
                        return reply('❌ Image, Video, Audio, Document, Sticker විතරයි support. File එකකට reply කරලා try කරන්න');
                    }

                    let processingMsg = await sock.sendMessage(from, { text: '⏳ *Uploading to Catbox.moe...*' }, { quoted: msg });

                    try {
                        const stream = await downloadContentFromMessage(quotedMsg[quotedType], quotedType.replace('Message', ''));
                        let buffer = Buffer.from([]);
                        for await (const chunk of stream) {
                            buffer = Buffer.concat([buffer, chunk]);
                        }

                        let ext = '.bin';
                        if (quotedType === 'imageMessage') ext = '.jpg';
                        else if (quotedType === 'videoMessage') ext = '.mp4';
                        else if (quotedType === 'audioMessage') ext = '.mp3';
                        else if (quotedType === 'stickerMessage') ext = '.webp';
                        else if (quotedMsg.documentMessage?.fileName) {
                            ext = '.' + quotedMsg.documentMessage.fileName.split('.').pop();
                        }

                        const fileName = `rgr_temp_${Date.now()}${ext}`;
                        fs.writeFileSync(fileName, buffer);

                        const form = new FormData();
                        form.append('reqtype', 'fileupload');
                        form.append('fileToUpload', fs.createReadStream(fileName));

                        const { data } = await axios.post('https://catbox.moe/user/api.php', form, {
                            headers: form.getHeaders(),
                            maxBodyLength: Infinity,
                            maxContentLength: Infinity
                        });

                        fs.unlinkSync(fileName);

                        if (data.startsWith('https://files.catbox.moe/')) {
                            const sizeKB = (buffer.length / 1024).toFixed(2);
                            const sizeMB = (buffer.length / 1024).toFixed(2);
                            const sizeText = buffer.length > 1024 * 1024? `${sizeMB} MB` : `${sizeKB} KB`;

                            await sock.sendMessage(from, {
                                text: `*✅ Upload Success!*\n\n*🔗 URL:* ${data}\n*📦 Size:* ${sizeText}\n*📁 Type:* ${quotedType.replace('Message', '')}\n\n_Powered by CR mini bot_ 💀`,
                                edit: processingMsg.key
                            });
                        } else {
                            throw new Error('Invalid response from Catbox');
                        }

                    } catch (err) {
                        console.log('Catbox Error:', err.message);
                        await sock.sendMessage(from, {
                            text: `❌ *Upload Failed!*\n\nReason: File එක ලොකු වැඩි/Net අවුලක්. Catbox 200MB limit.\nTry with smaller file.`,
                            edit: processingMsg.key
                        });
                    }
                    break;
                }

                case 'ts':
                case 'tiktoksearch':
                case 'ttsearch': {
                    if (!q) return reply(`*Usage:* ${prefix}ts <search query>\n\n*Example:* ${prefix}ts rgr edit\n${prefix}ts funny cat`);

                    let waitMsg = await sock.sendMessage(from, { text: `🔍 *Searching TikTok for:* ${q}...` }, { quoted: msg });

                    try {
                        const apiUrl = `https://www.tikwm.com/api/feed/search?keywords=${encodeURIComponent(q)}`;
                        const { data } = await axios.get(apiUrl);

                        if (!data.data ||!data.data.videos || data.data.videos.length === 0) {
                            return await sock.sendMessage(from, {
                                text: `❌ *No results found for:* ${q}\n\nTry වෙන keyword එකක්`,
                                edit: waitMsg.key
                            });
                        }

                        const results = data.data.videos.slice(0, 10);
                        let resultText = `*🎵 TikTok Search Results*\n`;
                        resultText += `*🔍 Query:* ${q}\n`;
                        resultText += `*📊 Found:* ${results.length} videos\n`;
                        resultText += `*─────────────────*\n\n`;

                        results.forEach((v, i) => {
                            const views = v.play_count > 1000000? `${(v.play_count/1000000).toFixed(1)}M` :
                                         v.play_count > 1000? `${(v.play_count/1000).toFixed(1)}K` : v.play_count;
                            const likes = v.digg_count > 1000000? `${(v.digg_count/1000000).toFixed(1)}M` :
                                         v.digg_count > 1000? `${(v.digg_count/1000).toFixed(1)}K` : v.digg_count;
                            const title = v.title.length > 50? v.title.slice(0, 50) + '...' : v.title;

                            resultText += `*${i+1}. ${title}*\n`;
                            resultText += ` 👤 @${v.author.unique_id}\n`;
                            resultText += ` 👁️ ${views} | ❤️ ${likes}\n`;
                            resultText += ` 🔗 https://www.tiktok.com/@${v.author.unique_id}/video/${v.video_id}\n\n`;
                        });

                        resultText += `_Reply number 1-${results.length} + ${prefix}ttdl to download_\n`;
                        resultText += `_Example: 1${prefix}ttdl_\n\n`;
                        resultText += `_Powered by CR Mini bot_ 💀`;

                        await sock.sendMessage(from, {
                            image: { url: results[0].cover },
                            caption: resultText,
                            edit: waitMsg.key
                        });

                        global.tiktokSearch[from] = results;

                    } catch (err) {
                        console.log('TikTok Search Error:', err.message);
                        await sock.sendMessage(from, {
                            text: `❌ *Search Failed!*\n\nReason: API limit or network error\nTry again after 1 min`,
                            edit: waitMsg.key
                        });
                    }
                    break;
                }

                case 'ttdl':
                case 'tiktokdl': {
                    if (!args[0]) return reply(`*Usage:* Search කරාට පස්සේ number එක දාලා ${prefix}ttdl ගහන්න\n\n*Example:* 1${prefix}ttdl`);

                    const index = parseInt(args[0]) - 1;

                    if (!global.tiktokSearch ||!global.tiktokSearch[from]) {
                        return reply(`❌ මුලින්ම ${prefix}ts <query> ගහලා search කරන්න`);
                    }

                    const videos = global.tiktokSearch[from];
                    if (index < 0 || index >= videos.length) {
                        return reply(`❌ Invalid number. 1-${videos.length} අතර number එකක් දෙන්න`);
                    }

                    const video = videos[index];
                    let dlMsg = await sock.sendMessage(from, { text: '⏳ *Downloading TikTok Video...*' }, { quoted: msg });

                    try {
                        const dlUrl = `https://www.tikwm.com/api?url=https://www.tiktok.com/@${video.author.unique_id}/video/${video.video_id}`;
                        const { data } = await axios.get(dlUrl);

                        if (!data.data ||!data.data.play) throw new Error('Download link not found');

                        const videoUrl = data.data.play;
                        const caption = `*🎵 TikTok Downloaded*\n\n*📝 Title:* ${video.title}\n*👤 Author:* @${video.author.unique_id}\n*👁️ Views:* ${video.play_count}\n*❤️ Likes:* ${video.digg_count}\n\n_Powered by CR Mini Bot_ 💀`;

                        await sock.sendMessage(from, {
                            video: { url: videoUrl },
                            caption: caption,
                            mimetype: 'video/mp4'
                        }, { quoted: msg });

                        await sock.sendMessage(from, { text: `✅ *Download Complete!*`, edit: dlMsg.key });

                    } catch (err) {
                        console.log('TikTok DL Error:', err.message);
                        await sock.sendMessage(from, {
                            text: `❌ *Download Failed!*\n\nVideo එක private/delete වෙලා ඇති\nවෙන එකක් try කරන්න`,
                            edit: dlMsg.key
                        });
                    }
                    break;
                }

                case 'song':
                case 'play':
                case 'yta': {
                    if (!q) return reply(`*Usage:* ${prefix}song <song name>\n\n*Example:*\n${prefix}song shape of you\n${prefix}song manike mage hithe`);

                    let searchMsg = await sock.sendMessage(from, { text: `🔍 *Searching:* ${q}...` }, { quoted: msg });

                    try {
                        const search = await yts(q);
                        if (!search.videos.length) {
                            return await soc