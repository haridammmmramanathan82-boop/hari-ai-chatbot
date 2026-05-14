const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

const contentTypes = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg"
};

function sendJson(res, status, body) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
}

function readRequestBody(req) {
    return new Promise((resolve, reject) => {
        let body = "";

        req.on("data", chunk => {
            body += chunk;

            if(body.length > 100000) {
                reject(new Error("Request too large"));
                req.destroy();
            }
        });

        req.on("end", () => resolve(body));
        req.on("error", reject);
    });
}

async function handleChat(req, res) {
    if(!GROQ_API_KEY) {
        sendJson(res, 500, { error: "API key is not set on the server." });
        return;
    }

    try {
        const body = await readRequestBody(req);
        const payload = JSON.parse(body || "{}");
        const messages = Array.isArray(payload.messages) ? payload.messages : [];

        const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${GROQ_API_KEY}`
            },
            body: JSON.stringify({
                model: "llama-3.3-70b-versatile",
                messages
            })
        });

        const data = await groqResponse.json();

        if(!groqResponse.ok) {
            sendJson(res, groqResponse.status, { error: data.error?.message || "Groq request failed." });
            return;
        }

        sendJson(res, 200, { reply: data.choices?.[0]?.message?.content || "" });
    } catch(error) {
        sendJson(res, 500, { error: error.message || "Server error." });
    }
}

function serveStatic(req, res) {
    const urlPath = req.url === "/" ? "/index.html" : decodeURIComponent(req.url.split("?")[0]);
    const filePath = path.join(__dirname, urlPath);

    if(!filePath.startsWith(__dirname)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
    }

    fs.readFile(filePath, (error, data) => {
        if(error) {
            res.writeHead(404);
            res.end("Not found");
            return;
        }

        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { "Content-Type": contentTypes[ext] || "application/octet-stream" });
        res.end(data);
    });
}

const server = http.createServer((req, res) => {
    if(req.url === "/api/chat" && req.method === "POST") {
        handleChat(req, res);
        return;
    }

    serveStatic(req, res);
});

server.listen(PORT, () => {
    console.log(`Hari AI server running on port ${PORT}`);
});
