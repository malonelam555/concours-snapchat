"use strict";

/*
 * ================================================================
 * SERVEUR + API DU CONCOURS
 * ================================================================
 *
 * Arborescence :
 *
 * concours/
 * ├── index.html
 * ├── server.js
 * └── package.json
 *
 * Installation locale :
 *   npm install
 *
 * Lancement local :
 *   node server.js
 *
 * Le serveur :
 *   1. sert index.html
 *   2. reçoit les données du formulaire
 *   3. vérifie les tickets côté serveur
 *   4. enregistre les participations
 *   5. envoie une notification Telegram
 *
 * IMPORTANT — SÉCURITÉ :
 * Le token Telegram et le chat ID ne sont PLUS écrits en dur ici.
 * Ils sont lus depuis les variables d'environnement BOT_TOKEN et
 * CHAT_ID. Sur ton hébergeur (ex. Render), tu les configures dans
 * le tableau de bord ("Environment"), jamais dans le code source.
 *
 * En local, tu peux créer un fichier .env (non commité sur GitHub)
 * ou simplement lancer :
 *   BOT_TOKEN=xxxx CHAT_ID=yyyy node server.js
 */


/* ================================================================
   CONFIGURATION TELEGRAM (depuis les variables d'environnement)
   ================================================================ */

const BOT_TOKEN = process.env.BOT_TOKEN || "";

const CHAT_ID = process.env.CHAT_ID || "";


/* ================================================================
   MODULES
   ================================================================ */

const express = require("express");
const fs = require("fs");
const path = require("path");
const https = require("https");


/* ================================================================
   APPLICATION
   ================================================================ */

const app = express();

const PORT = process.env.PORT || 3000;

const HOST = "0.0.0.0";


/* ================================================================
   FICHIERS
   ================================================================ */

const INDEX_FILE =
    path.join(__dirname, "index.html");

const PARTICIPATIONS_FILE =
    path.join(__dirname, "participations.json");


/* ================================================================
   TICKETS GAGNANTS
   ================================================================ */

const winningTickets = [
    "0001",
    "0002",
    "0003",
    "0004",
    "0005",
    "6271",
    "6328",
    "7361",
    "0271"
];


/* ================================================================
   MIDDLEWARE
   ================================================================ */

app.use(
    express.json({
        limit: "20kb"
    })
);


/* ================================================================
   HEADERS DE SÉCURITÉ
   ================================================================ */

app.use((req, res, next) => {

    res.setHeader(
        "X-Content-Type-Options",
        "nosniff"
    );

    res.setHeader(
        "X-Frame-Options",
        "DENY"
    );

    res.setHeader(
        "Referrer-Policy",
        "strict-origin-when-cross-origin"
    );

    res.setHeader(
        "Permissions-Policy",
        "camera=(), microphone=(), geolocation=()"
    );

    next();
});


/* ================================================================
   INITIALISATION DES PARTICIPATIONS
   ================================================================ */

function ensureParticipationFile() {

    if (!fs.existsSync(PARTICIPATIONS_FILE)) {

        fs.writeFileSync(
            PARTICIPATIONS_FILE,
            "[]",
            "utf8"
        );
    }
}


function readParticipations() {

    ensureParticipationFile();

    try {

        const content =
            fs.readFileSync(
                PARTICIPATIONS_FILE,
                "utf8"
            );

        const data =
            JSON.parse(content);

        return Array.isArray(data)
            ? data
            : [];

    } catch (error) {

        console.error(
            "Erreur lecture participations :",
            error
        );

        return [];
    }
}


function saveParticipations(data) {

    fs.writeFileSync(
        PARTICIPATIONS_FILE,
        JSON.stringify(
            data,
            null,
            2
        ),
        "utf8"
    );
}


ensureParticipationFile();


/* ================================================================
   NETTOYAGE / VALIDATION
   ================================================================ */

function cleanText(value, maxLength) {

    if (typeof value !== "string") {
        return "";
    }

    return value
        .trim()
        .replace(/[<>]/g, "")
        .slice(0, maxLength);
}


function cleanPhone(value) {

    if (typeof value !== "string") {
        return "";
    }

    return value
        .trim()
        .replace(/[^\d+\s().-]/g, "")
        .slice(0, 25);
}


function isValidTicket(ticket) {

    return /^\d{4}$/.test(ticket);
}


function isWinningTicket(ticket) {

    return winningTickets.includes(ticket);
}


/* ================================================================
   TELEGRAM
   ================================================================ */

function sendTelegramMessage(message) {

    return new Promise((resolve, reject) => {

        if (!BOT_TOKEN) {

            reject(
                new Error(
                    "BOT_TOKEN non configuré (variable d'environnement manquante)."
                )
            );

            return;
        }


        if (!CHAT_ID) {

            reject(
                new Error(
                    "CHAT_ID non configuré (variable d'environnement manquante)."
                )
            );

            return;
        }


        const payload =
            JSON.stringify({
                chat_id: CHAT_ID,
                text: message,
                disable_web_page_preview: true
            });


        const request =
            https.request(
                {
                    hostname:
                        "api.telegram.org",

                    path:
                        `/bot${BOT_TOKEN}/sendMessage`,

                    method: "POST",

                    headers: {
                        "Content-Type":
                            "application/json",

                        "Content-Length":
                            Buffer.byteLength(
                                payload
                            )
                    },

                    timeout: 10000
                },

                (response) => {

                    let data = "";

                    response.on(
                        "data",
                        (chunk) => {
                            data += chunk;
                        }
                    );

                    response.on(
                        "end",
                        () => {

                            if (
                                response.statusCode >= 200 &&
                                response.statusCode < 300
                            ) {

                                resolve(data);

                            } else {

                                reject(
                                    new Error(
                                        `Telegram HTTP ${response.statusCode}: ${data}`
                                    )
                                );
                            }
                        }
                    );
                }
            );


        request.on(
            "timeout",
            () => {

                request.destroy(
                    new Error(
                        "Timeout Telegram."
                    )
                );
            }
        );


        request.on(
            "error",
            reject
        );


        request.write(payload);

        request.end();
    });
}


/* ================================================================
   MESSAGE TELEGRAM
   ================================================================ */

function buildTelegramMessage(participation) {

    const result =
        participation.isWinner
            ? "🏆 TICKET GAGNANT"
            : "❌ TICKET NON GAGNANT";


    return [
        "🎟️ NOUVELLE PARTICIPATION",
        "",
        `👻 Snapchat : ${participation.snapchatUsername}`,
        `📱 Téléphone : ${participation.phoneNumber}`,
        `🎫 Ticket : ${participation.ticketNumber}`,
        `📊 Résultat : ${result}`,
        "",
        `🕐 Date : ${participation.participatedAt}`
    ].join("\n");
}


/* ================================================================
   API PRINCIPALE
   ================================================================ */

app.post(
    "/api/participation",
    async (req, res) => {

        try {

            const snapchatUsername =
                cleanText(
                    req.body.snapchatUsername,
                    50
                );


            const phoneNumber =
                cleanPhone(
                    req.body.phoneNumber
                );


            const ticketNumber =
                cleanText(
                    req.body.ticketNumber,
                    4
                );


            if (!snapchatUsername) {

                return res.status(400).json({
                    success: false,
                    error:
                        "Le pseudo Snapchat est requis."
                });
            }


            const digitsOnly =
                phoneNumber.replace(
                    /\D/g,
                    ""
                );


            if (
                !phoneNumber ||
                digitsOnly.length < 6
            ) {

                return res.status(400).json({
                    success: false,
                    error:
                        "Le numéro de téléphone est invalide."
                });
            }


            if (
                !isValidTicket(
                    ticketNumber
                )
            ) {

                return res.status(400).json({
                    success: false,
                    error:
                        "Le ticket doit contenir 4 chiffres."
                });
            }


            const isWinner =
                isWinningTicket(
                    ticketNumber
                );


            const participation = {

                id:
                    `${Date.now()}-${Math.random()
                        .toString(36)
                        .slice(2, 10)}`,

                snapchatUsername,

                phoneNumber,

                ticketNumber,

                isWinner,

                participatedAt:
                    new Date().toISOString()
            };


            const participations =
                readParticipations();


            participations.push(
                participation
            );


            saveParticipations(
                participations
            );


            try {

                await sendTelegramMessage(
                    buildTelegramMessage(
                        participation
                    )
                );

            } catch (telegramError) {

                /*
                 * La participation reste enregistrée même
                 * si Telegram est momentanément indisponible.
                 */

                console.error(
                    "Telegram :",
                    telegramError.message
                );
            }


            return res.json({

                success: true,

                winner: isWinner

            });

        } catch (error) {

            console.error(
                "Erreur serveur :",
                error
            );

            return res.status(500).json({

                success: false,

                error:
                    "Erreur interne du serveur."
            });
        }
    }
);


/* ================================================================
   TEST DU SERVEUR
   ================================================================ */

app.get(
    "/api/health",
    (req, res) => {

        res.json({
            online: true,
            service: "concours"
        });
    }
);


/* ================================================================
   SERVIR LE HTML
   ================================================================ */

app.get(
    "/",
    (req, res) => {

        if (
            !fs.existsSync(
                INDEX_FILE
            )
        ) {

            return res.status(500).send(
                "index.html est introuvable."
            );
        }


        res.sendFile(
            INDEX_FILE
        );
    }
);


/* ================================================================
   404
   ================================================================ */

app.use(
    (req, res) => {

        res.status(404).json({
            success: false,
            error: "Page introuvable."
        });
    }
);


/* ================================================================
   DÉMARRAGE
   ================================================================ */

app.listen(
    PORT,
    HOST,
    () => {

        console.log("");
        console.log(
            "======================================"
        );

        console.log(
            "     CONCOURS — SERVEUR ACTIF"
        );

        console.log(
            "======================================"
        );

        console.log(
            `URL : http://localhost:${PORT}`
        );

        console.log(
            `Tickets gagnants : ${winningTickets.length}`
        );

        console.log(
            `Telegram configuré : ${Boolean(BOT_TOKEN && CHAT_ID)}`
        );

        console.log(
            "======================================"
        );

        console.log("");
    }
);
