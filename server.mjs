import http from "node:http";

const PORT = process.env.PORT || 3000;
const BASE = "https://archive.org";

const manifest = {
  id: "in.kouzu.archive.lossless.render",
  name: "Archive Lossless",
  version: "1.0.0",
  description: "Internet Archive FLAC music source for ReChord",
  resources: ["search", "stream"],
  allowDownloads: 0,
  settings: [
    {
      key: "quality",
      name: "Audio quality",
      type: "select",
      default: "lossless",
      options: [
        { value: "lossless", label: "Lossless" },
        { value: "high", label: "High quality" }
      ]
    }
  ]
};

function json(res, data, status = 200) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
}

function encodeTrack(identifier, filename) {
  return Buffer.from(JSON.stringify({ identifier, filename })).toString("base64url");
}

function decodeTrack(value) {
  try {
    return JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function isAllowedLicense(value) {
  const license = String(value || "").toLowerCase();
  return license.includes("creativecommons.org") || license.includes("publicdomain");
}

function audioUrl(identifier, filename) {
  const encodedIdentifier = encodeURIComponent(identifier);
  const encodedFilename = filename.split("/").map(encodeURIComponent).join("/");
  return `${BASE}/download/${encodedIdentifier}/${encodedFilename}`;
}

async function searchMusic(query) {
  const term = String(query || "")
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .trim();

  if (!term) return [];

  const params = new URLSearchParams({
    q: `mediatype:audio AND format:FLAC AND "${term}"`,
    "fl[]": "identifier,title,creator,contributor,year",
    rows: "50",
    page: "1",
    output: "json"
  });

  const response = await fetch(`${BASE}/advancedsearch.php?${params}`);
  if (!response.ok) throw new Error("Archive.org search failed");

  const data = await response.json();
  const docs = data.response?.docs || [];
  const tracks = [];

  for (const item of docs) {
    try {
      if (!item.identifier) continue;

      const metaResponse = await fetch(
        `${BASE}/metadata/${encodeURIComponent(item.identifier)}`
      );
      if (!metaResponse.ok) continue;

      const metadata = await metaResponse.json();
      if (!isAllowedLicense(metadata.metadata?.licenseurl)) continue;

      const files = metadata.files || [];
      const flac = files.find(file =>
        String(file.name || "").toLowerCase().endsWith(".flac") &&
        file.source === "original"
      );
      if (!flac) continue;

      const filename = flac.name.split("/").pop();
      tracks.push({
        id: encodeTrack(item.identifier, flac.name),
        title: filename.replace(/\.flac$/i, "").replace(/[_-]+/g, " "),
        artist: metadata.metadata?.creator || item.creator || item.contributor || "Unknown Artist",
        album: metadata.metadata?.album || item.title || "",
        duration: Number(flac.length || 0),
        artworkURL: `${BASE}/services/img/${encodeURIComponent(item.identifier)}`,
        format: "flac",
        audioQuality: "LOSSLESS"
      });
    } catch (error) {
      console.error("Item skipped:", item.identifier, error.message);
    }

    if (tracks.length >= 10) break;
  }

  return tracks;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    });
    return res.end();
  }

  if (url.pathname === "/" || url.pathname === "/health") {
    return json(res, { ok: true, service: "archive-lossless", status: "online" });
  }

  if (url.pathname === "/manifest.json") {
    return json(res, manifest);
  }

  if (url.pathname === "/search") {
    try {
      const tracks = await searchMusic(url.searchParams.get("q") || "");
      return json(res, { tracks });
    } catch (error) {
      console.error("Search error:", error);
      return json(res, { error: "Search failed", message: error.message, tracks: [] }, 500);
    }
  }

  if (url.pathname.startsWith("/stream/")) {
    try {
      const encodedId = url.pathname.slice("/stream/".length);
      const track = decodeTrack(encodedId);
      if (!track?.identifier || !track?.filename || !track.filename.toLowerCase().endsWith(".flac")) {
        return json(res, { error: "Invalid track" }, 400);
      }

      const metaResponse = await fetch(
        `${BASE}/metadata/${encodeURIComponent(track.identifier)}`
      );
      if (!metaResponse.ok) return json(res, { error: "Track metadata unavailable" }, 404);

      const metadata = await metaResponse.json();
      if (!isAllowedLicense(metadata.metadata?.licenseurl)) {
        return json(res, { error: "Track is not marked with an accepted license" }, 403);
      }

      const file = (metadata.files || []).find(item => item.name === track.filename);
      if (!file || file.source !== "original" || !String(file.name).toLowerCase().endsWith(".flac")) {
        return json(res, { error: "Original FLAC file not found" }, 404);
      }

      return json(res, {
        url: audioUrl(track.identifier, track.filename),
        format: "flac",
        quality: "Original Lossless",
        codec: "FLAC",
        container: "FLAC",
        manifest: null,
        encrypted: false
      });
    } catch (error) {
      console.error("Stream error:", error);
      return json(res, { error: "Stream lookup failed", message: error.message }, 500);
    }
  }

  return json(res, { error: "Not found" }, 404);
});

server.listen(PORT, () => {
  console.log(`Archive Lossless listening on port ${PORT}`);
});
