/**
 * OpenAPI 3.0 specification for the public AYTU+ API.
 * Served at /api/openapi and rendered as interactive docs at /api/docs.
 *
 * The same document describes the app API (this deployment) and points to
 * the hosted AYTU Voice API (aytu-tts) for the /api/synthesize protocol.
 */

const AUDIO_WAV = { "audio/wav": { schema: { type: "string", format: "binary" } } };

export const AYTU_OPENAPI = {
  openapi: "3.0.3",
  info: {
    title: "AYTU+ API",
    version: "1.4.0",
    description:
      "Public REST API of AYTU+ — the trilingual (Kazakh / Russian / Uzbek) AAC communicator " +
      "for non-speaking children (Qoldau Hackathon 2026).\n\n" +
      "**Speech synthesis**: POST (or cacheable GET) `/api/tts` returns `audio/wav`. " +
      "The engine chain is local Piper/MMS → in-process Node MMS → remote/self-hosted API → " +
      "cloud providers, so a request almost always succeeds even when a tier is down.\n\n" +
      "**Voice models** can be listed, installed (from the manifest or ANY custom `.onnx` URL), " +
      "monitored and uninstalled through `/api/voices*`.\n\n" +
      "The standalone **AYTU Voice API** (same `/api/synthesize` protocol, all 9 local voices, " +
      "no Python required) is hosted at https://aytu-tts.onrender.com and self-hostable in one " +
      "command — see the `selfhost/` folder of the repository.",
    license: { name: "MIT", url: "https://github.com/emixor/aytu/blob/main/LICENSE" },
    contact: { name: "AYTU+ team", url: "https://github.com/emixor/aytu" },
  },
  servers: [
    { url: "/", description: "This deployment" },
    { url: "https://aytu-delta.vercel.app", description: "Vercel (production)" },
    { url: "https://aytu.fly.dev", description: "Fly.io (full app + local voices)" },
    { url: "https://aytu-tts.onrender.com", description: "AYTU Voice API (TTS only, /api/synthesize)" },
  ],
  tags: [
    { name: "Core", description: "Service info and health" },
    { name: "TTS", description: "Speech synthesis (Kazakh/Russian/Uzbek)" },
    { name: "Voices", description: "Voice model manager: install / monitor / remove" },
    { name: "Symbols", description: "AAC pictogram vocabulary" },
    { name: "Phrases", description: "Saved and quick phrases" },
    { name: "Favorites", description: "Favorite symbol set" },
    { name: "Profile", description: "Child profile, voice & engine settings" },
    { name: "Usage", description: "Communication statistics" },
    { name: "Schedule", description: "Visual daily routine board" },
    { name: "Passport", description: "Child passport (emergency info)" },
    { name: "Recordings", description: "Family voice recordings" },
    { name: "E-Guide", description: "Government services navigator" },
  ],
  paths: {
    "/api": {
      get: {
        tags: ["Core"],
        summary: "API info",
        responses: {
          "200": {
            description: "Service metadata",
            content: {
              "application/json": {
                schema: { type: "object" },
                example: { ok: true, service: "aytu-plus", docs: "/api/docs", openapi: "/api/openapi" },
              },
            },
          },
        },
      },
    },
    "/api/health": {
      get: {
        tags: ["Core"],
        summary: "Health check",
        responses: {
          "200": {
            description: "OK",
            content: {
              "application/json": {
                schema: { type: "object" },
                example: { ok: true, service: "aytu-plus", db: true, ttsService: true, symbolCount: 104 },
              },
            },
          },
        },
      },
    },

    // ------------------------------------------------------------------ TTS
    "/api/tts": {
      post: {
        tags: ["TTS"],
        summary: "Synthesize speech",
        description:
          "Returns `audio/wav`. `engine:auto` walks the full fallback chain " +
          "(local → node → remote → cloud). Missing local voices trigger a background " +
          "auto-download; the response then carries `X-Aytu-Downloading` and the chain " +
          "falls through to the next engine so speech still plays.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["text"],
                properties: {
                  text: { type: "string", maxLength: 1000, example: "Сәлем! Мен су ішкім келеді." },
                  lang: { type: "string", enum: ["kk", "ru", "uz", "en"], example: "kk" },
                  voice: { type: "string", example: "kk-issai", description: "Voice id from /api/voices" },
                  speed: { type: "number", minimum: 0.5, maximum: 1.5, example: 1 },
                  engine: {
                    type: "string",
                    enum: ["auto", "local", "node", "remote", "cloud", "cartesia", "deepgram", "gtranslate"],
                    example: "auto",
                  },
                  remoteUrl: { type: "string", description: "Override custom/self-hosted aytu-tts API for this request" },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Synthesized audio",
            headers: {
              "X-Aytu-Engine": { schema: { type: "string" }, description: "Engine that produced the audio" },
              "X-Aytu-Voice": { schema: { type: "string" }, description: "Voice id used" },
              "X-Aytu-Speed-Mode": { schema: { type: "string", enum: ["server", "client"] } },
              "X-Aytu-Downloading": { schema: { type: "string" }, description: "Present when a voice is being auto-downloaded" },
            },
            content: AUDIO_WAV,
          },
          "400": { description: "text is required" },
          "502": { description: "All engines failed (body includes error details)" },
        },
      },
      get: {
        tags: ["TTS"],
        summary: "Synthesize speech (cacheable GET)",
        description:
          "Same parameters as POST, passed as query strings. Identical requests return " +
          "immutable audio with a stable ETag — browsers, the service worker and CDNs " +
          "reuse the response, enabling fully offline speech.",
        parameters: [
          { name: "text", in: "query", required: true, schema: { type: "string" }, example: "Сәлем, әже!" },
          { name: "lang", in: "query", schema: { type: "string", enum: ["kk", "ru", "uz", "en"] } },
          { name: "voice", in: "query", schema: { type: "string" }, example: "kk-issai" },
          { name: "speed", in: "query", schema: { type: "number", minimum: 0.5, maximum: 1.5 } },
          { name: "engine", in: "query", schema: { type: "string", enum: ["auto", "local", "node", "remote", "cloud", "cartesia", "deepgram", "gtranslate"] } },
        ],
        responses: {
          "200": { description: "Synthesized audio (ETag cacheable)", content: AUDIO_WAV },
          "304": { description: "Not modified (ETag match)" },
        },
      },
    },

    // --------------------------------------------------------------- Voices
    "/api/voices": {
      get: {
        tags: ["Voices"],
        summary: "List available voices",
        description: "Merged list: local service voices (with live install state), Node-engine voices, remote API voices and cloud provider voices.",
        responses: { "200": { description: "Voice catalog", content: { "application/json": { schema: { type: "object" } } } } },
      },
    },
    "/api/voices/install": {
      post: {
        tags: ["Voices"],
        summary: "Install a voice model",
        description:
          "Three modes: `{id}` installs one manifest voice; `{ids:[...]}` installs several; " +
          "`{url, name, lang, engine}` installs ANY user-provided `.onnx` (piper needs a sibling " +
          "`.onnx.json`; mms needs `-tokens.txt` or `vocab.json`). Downloads are sha256-verified, " +
          "atomic and resumable; progress is polled at /api/voices/downloads.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  id: { type: "string", example: "kk-issai" },
                  ids: { type: "array", items: { type: "string" }, example: ["kk-raya", "ru-irina"] },
                  url: { type: "string", example: "https://huggingface.co/rhasspy/piper-voices/resolve/main/kk/kk_KZ/issai/high/kk_KZ-issai-high.onnx" },
                  name: { type: "string", pattern: "^[a-z][a-z0-9-]{1,30}$", example: "my-kk-voice" },
                  lang: { type: "string", enum: ["kk", "ru", "uz"] },
                  engine: { type: "string", enum: ["piper", "mms"] },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Install queued", content: { "application/json": { schema: { type: "object" } } } },
          "400": { description: "Validation error" },
        },
      },
    },
    "/api/voices/uninstall": {
      post: {
        tags: ["Voices"],
        summary: "Uninstall a voice",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { id: { type: "string" } } } } } },
        responses: { "200": { description: "Removed" } },
      },
    },
    "/api/voices/downloads": {
      get: {
        tags: ["Voices"],
        summary: "Download progress",
        description: "Live progress (percent, speed, ETA) for the active download, the queue and recent history.",
        responses: { "200": { description: "Download state", content: { "application/json": { schema: { type: "object" } } } } },
      },
    },
    "/api/voices/downloads/cancel": {
      post: {
        tags: ["Voices"],
        summary: "Cancel a download",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { id: { type: "string" } } } } } },
        responses: { "200": { description: "Canceled" } },
      },
    },
    "/api/voices/downloads/retry": {
      post: {
        tags: ["Voices"],
        summary: "Retry a failed download",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { id: { type: "string" } } } } } },
        responses: { "200": { description: "Requeued" } },
      },
    },
    "/api/voices/remote-check": {
      post: {
        tags: ["Voices"],
        summary: "Test a custom/self-hosted TTS API",
        description: "Checks health + voice count of any aytu-tts-compatible API URL.",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { url: { type: "string", example: "http://localhost:3098" } } } } } },
        responses: { "200": { description: "Probe result" } },
      },
    },

    // -------------------------------------------------------------- Symbols
    "/api/symbols": {
      get: {
        tags: ["Symbols"],
        summary: "List symbols",
        parameters: [
          { name: "category", in: "query", schema: { type: "string" }, description: "Filter by category" },
          { name: "q", in: "query", schema: { type: "string" }, description: "Search label" },
        ],
        responses: { "200": { description: "Symbol list", content: { "application/json": { schema: { type: "array", items: { type: "object" } } } } } },
      },
      post: {
        tags: ["Symbols"],
        summary: "Create a custom symbol (e.g. photo of the child's own toy)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["category", "labelKk", "labelRu", "labelUz", "image"],
                properties: {
                  category: { type: "string", example: "family" },
                  labelKk: { type: "string", example: "Ата" },
                  labelRu: { type: "string", example: "Дедушка" },
                  labelUz: { type: "string", example: "Bobo" },
                  speakKk: { type: "string" },
                  speakRu: { type: "string" },
                  speakUz: { type: "string" },
                  image: { type: "string", description: "data:image/... base64 (max ~1.8MB)" },
                },
              },
            },
          },
        },
        responses: { "201": { description: "Created" } },
      },
    },
    "/api/symbols/{id}": {
      patch: {
        tags: ["Symbols"],
        summary: "Update a symbol",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Updated" } },
      },
      delete: {
        tags: ["Symbols"],
        summary: "Delete a custom symbol",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Deleted" } },
      },
    },

    // -------------------------------------------------------------- Phrases
    "/api/phrases": {
      get: {
        tags: ["Phrases"],
        summary: "List saved phrases",
        parameters: [{ name: "quick", in: "query", schema: { type: "string", enum: ["1"] }, description: "Only quick phrases" }],
        responses: { "200": { description: "Phrase list" } },
      },
      post: {
        tags: ["Phrases"],
        summary: "Save a phrase",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name"],
                properties: {
                  name: { type: "string", example: "Менің сүйікті сөйлемім" },
                  symbolIds: { type: "string", description: "Comma-separated symbol ids" },
                  textKk: { type: "string" },
                  textRu: { type: "string" },
                  textUz: { type: "string" },
                  isQuick: { type: "boolean" },
                },
              },
            },
          },
        },
        responses: { "201": { description: "Created" } },
      },
    },
    "/api/phrases/{id}": {
      post: { tags: ["Phrases"], summary: "Register usage (usage++)", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Counted" } } },
      delete: { tags: ["Phrases"], summary: "Delete a phrase", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Deleted" } } },
    },

    // ------------------------------------------------------------ Favorites
    "/api/favorites": {
      get: { tags: ["Favorites"], summary: "Get favorites", responses: { "200": { description: "Favorite set" } } },
      put: {
        tags: ["Favorites"],
        summary: "Replace the favorite set",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["symbolIds"], properties: { symbolIds: { type: "array", maxItems: 24, items: { type: "string" } } } } } } },
        responses: { "200": { description: "Replaced" } },
      },
    },

    // -------------------------------------------------------------- Profile
    "/api/profile": {
      get: { tags: ["Profile"], summary: "Get the child profile", responses: { "200": { description: "Profile" } } },
      put: {
        tags: ["Profile"],
        summary: "Update the profile",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  childName: { type: "string" },
                  avatar: { type: "string" },
                  language: { type: "string", enum: ["kk", "ru", "uz"] },
                  voiceEngine: { type: "string", enum: ["auto", "local", "node", "remote", "browser", "cloud", "cartesia", "deepgram", "gtranslate"] },
                  voiceId: { type: "string" },
                  speed: { type: "number", minimum: 0.5, maximum: 1.5 },
                  customTtsUrl: { type: "string", description: "Custom/self-hosted aytu-tts API base URL ('' clears)" },
                },
              },
            },
          },
        },
        responses: { "200": { description: "Updated" } },
      },
    },

    // ---------------------------------------------------------------- Usage
    "/api/usage": {
      post: {
        tags: ["Usage"],
        summary: "Track a communication event",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["type"],
                properties: {
                  type: { type: "string", enum: ["word", "phrase", "quick_phrase", "ar_card", "keyboard"] },
                  symbolId: { type: "string", nullable: true },
                  text: { type: "string" },
                  lang: { type: "string", enum: ["kk", "ru", "uz"] },
                },
              },
            },
          },
        },
        responses: { "201": { description: "Tracked" } },
      },
    },
    "/api/usage/stats": {
      get: { tags: ["Usage"], summary: "Usage statistics (today / week / top symbols / 14-day chart)", responses: { "200": { description: "Stats" } } },
    },

    // ------------------------------------------------------------- Schedule
    "/api/schedule": {
      get: { tags: ["Schedule"], summary: "Get the visual daily routine", responses: { "200": { description: "Slots" } } },
      post: {
        tags: ["Schedule"],
        summary: "Add a routine slot",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["titleKk", "titleRu", "titleUz"],
                properties: {
                  titleKk: { type: "string" },
                  titleRu: { type: "string" },
                  titleUz: { type: "string" },
                  symbolId: { type: "string", nullable: true },
                  image: { type: "string", nullable: true },
                  done: { type: "boolean" },
                },
              },
            },
          },
        },
        responses: { "201": { description: "Created" } },
      },
      patch: {
        tags: ["Schedule"],
        summary: "Reorder / reset slots",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { order: { type: "array", items: { type: "string" } }, resetDone: { type: "boolean" } },
              },
            },
          },
        },
        responses: { "200": { description: "Updated" } },
      },
      delete: {
        tags: ["Schedule"],
        summary: "Delete one slot (?id=) or all (?all=1)",
        parameters: [
          { name: "id", in: "query", schema: { type: "string" } },
          { name: "all", in: "query", schema: { type: "string", enum: ["1"] } },
        ],
        responses: { "200": { description: "Deleted" } },
      },
    },
    "/api/schedule/{id}": {
      patch: { tags: ["Schedule"], summary: "Update a slot (done toggle)", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Updated" } } },
      delete: { tags: ["Schedule"], summary: "Delete a slot", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Deleted" } } },
    },

    // -------------------------------------------------------------- Passport
    "/api/passport": {
      get: { tags: ["Passport"], summary: "Get the child passport (emergency info)", responses: { "200": { description: "Passport" } } },
      put: {
        tags: ["Passport"],
        summary: "Update the passport",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  noteKk: { type: "string", nullable: true },
                  noteRu: { type: "string", nullable: true },
                  noteUz: { type: "string", nullable: true },
                  emergencyContactName: { type: "string", nullable: true },
                  emergencyContactPhone: { type: "string", nullable: true },
                },
              },
            },
          },
        },
        responses: { "200": { description: "Updated" } },
      },
    },

    // ------------------------------------------------------------ Recordings
    "/api/recordings": {
      get: {
        tags: ["Recordings"],
        summary: "List family voice recordings",
        parameters: [{ name: "symbolId", in: "query", schema: { type: "string" } }],
        responses: { "200": { description: "Recordings" } },
      },
      post: {
        tags: ["Recordings"],
        summary: "Upload a recording (parent's own voice for a symbol)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["label", "text"],
                properties: {
                  label: { type: "string" },
                  text: { type: "string" },
                  lang: { type: "string", enum: ["kk", "ru", "uz"] },
                  recordedBy: { type: "string", example: "Ана" },
                  symbolId: { type: "string", nullable: true },
                  durationMs: { type: "integer" },
                  audio: { type: "string", description: "data:audio/webm;base64,..." },
                },
              },
            },
          },
        },
        responses: { "201": { description: "Created" } },
      },
      delete: {
        tags: ["Recordings"],
        summary: "Delete a recording",
        parameters: [{ name: "id", in: "query", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Deleted" } },
      },
    },
    "/api/recordings/audio": {
      get: {
        tags: ["Recordings"],
        summary: "Fetch recording audio",
        parameters: [{ name: "id", in: "query", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Audio bytes", content: { "audio/webm": { schema: { type: "string", format: "binary" } } } } },
      },
    },

    // --------------------------------------------------------------- E-Guide
    "/api/eguide": {
      get: {
        tags: ["E-Guide"],
        summary: "Government assistance navigator (ПМПК, ИПРА, allowances)",
        description: "Informational content only — explains services, documents and official links. No advice, no claims.",
        responses: { "200": { description: "Service catalog" } },
      },
    },
  },
} as const;
