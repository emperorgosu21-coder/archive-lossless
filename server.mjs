import http from "node:http";

const PORT = process.env.PORT || 3000;
const BASE = "https://archive.org";


const manifest = {
  id: "in.kouzu.archive.lossless.render",
  name: "Archive Lossless",
  version: "1.0.0",
  description: "Internet Archive FLAC music source for BitChord",
  resources: ["search", "stream"],
  allowDownloads: 0,
  settings: [
    {
      key: "quality",
      type: "select",
      default: "lossless",
      options: [
        { label: "Lossless FLAC", value: "lossless" },
        { label: "High Quality", value: "high" }
      ]
    }
  ]
};

function json(res, data, status = 200) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(JSON.stringify(data));
}

function encodeTrack(identifier, filename) {
  return Buffer.from(
    JSON.stringify({ identifier, filename })
  ).toString("base64url");
}

function decodeTrack(id) {
  return JSON.parse(
    Buffer.from(id, "base64url").toString("utf8")
  );
}

function isAllowedLicense(value) {
  const license = String(value || "").toLowerCase();

  return license.includes("creativecommons.org") ||
         license.includes("publicdomain");
}

function audioUrl(identifier, filename) {
  const safeName = filename
    .split("/")
    .map(encodeURIComponent)
    .join("/");

  return `${BASE}/download/${encodeURIComponent(identifier)}/${safeName}`;
}



async function searchMusic(query) {
  const term = query
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .trim();

  if (!term) return [];

  const params = new URLSearchParams({
    q: `mediatype:audio AND format:FLAC AND "${term}"`,
    "fl[]": "identifier,title,creator,contributor,year,licenseurl",
    rows: "30",
    page: "1",
    output: "json"
  });

  const response = await fetch(
    `${BASE}/advancedsearch.php?${params}`
  );

  if (!response.ok) {
    throw new Error("Archive search failed");
  }

  const data = await response.json();
  const docs = data.response?.docs || [];
  const tracks = [];

  for (const item of docs) {
    try {
      const metaResponse = await fetch(
        `${BASE}/metadata/${encodeURIComponent(item.identifier)}`
      );

      if (!metaResponse.ok) continue;

      const metadata = await metaResponse.json();

      if (!isAllowedLicense(metadata.metadata?.licenseurl)) {
        continue;
      }

      const files = metadata.files || [];

      const flacs = files.filter(file =>
        file.name?.toLowerCase().endsWith(".flac") &&
        !file.name.includes("/") &&
        file.source === "original"
      );

      for (const file of flacs.slice(0, 1)) {
        tracks.push({
          id: encodeTrack(item.identifier, file.name),
          title: file.name
            .replace(/\.flac$/i, "")
            .replace(/[_-]+/g, " "),
          artist:
            metadata.metadata?.creator ||
            item.creator ||
            item.contributor ||
            "Unknown Artist",
          album: metadata.metadata?.album || item.title || "",
          duration: 0,
          artworkURL:
            `${BASE}/services/img/${encodeURIComponent(item.identifier)}`,
          format: "flac",
          audioQuality: "LOSSLESS"
        });
      }
    } catch (error) {
      console.error("Item skipped:", error.message);
    }

    if (tracks.length >= 10) break;
  }

  return tracks;
}

  });

  const response = await fetch(
    `${BASE}/advancedsearch.php?${params}`
  );

  if (!response.ok) throw new Error("Archive search failed");

  const data = await response.json();
  const docs = data.response?.docs || [];

  const tracks = [];

  for (const item of docs) {
    try {
      const metaResponse = await fetch(
        `${BASE}/metadata/${encodeURIComponent(item.identifier)}`
      );

      if (!metaResponse.ok) continue;

      const metadata = await metaResponse.json();

      const license = metadata.metadata?.licenseurl;

      if (!isAllowedLicense(license)) continue;

      const files = metadata.files || [];

      const flacs = files.filter(file =>
        file.name?.toLowerCase().endsWith(".flac") &&
        !file.name.includes("/") &&
        file.source === "original"
      );

      for (const file of flacs.slice(0, 1)) {
        tracks.push({
          id: encodeTrack(item.identifier, file.name),
          title: file.name.replace(/\.flac$/i, "").replace(/[_-]+/g, " "),
          artist: metadata.metadata?.creator || item.contributor || "Unknown Artist",
          album: metadata.metadata?.album || item.title || "",
          duration: Number(file.length) || 0,
          artworkURL: `${BASE}/services/img/${encodeURIComponent(item.identifier)}`,
          format: "flac",
          audioQuality: "LOSSLESS"
        });
      }

    } catch (error) {
      console.error("Item skipped:", error.message);
    }

    if (tracks.length >= 10) break;
  }

  return tracks;
}
);

  const response = await fetch(
    `${BASE}/advancedsearch.php?${params}`
  );

  if (!response.ok) throw new Error("Archive search failed");

  const data = await response.json();
  const docs = data.response?.docs || [];

  const tracks = [];

  for (const item of docs) {
    if (!isAllowedLicense(item.licenseurl)) continue;

    try {
      const metaResponse = await fetch(
        `${BASE}/metadata/${encodeURIComponent(item.identifier)}`
      );

      if (!metaResponse.ok) continue;

      const metadata = await metaResponse.json();
      const files = metadata.files || [];

      const flacs = files.filter(file =>
        file.name?.toLowerCase().endsWith(".flac") &&
        !file.name.includes("/")
      );

      if (!flacs.length) continue;

      const words = query.toLowerCase().split(/\s+/);

      flacs.sort((a, b) => {
        const score = file =>
          words.reduce((n, word) =>
            n + (file.name.toLowerCase().includes(word) ? 1 : 0), 0
          );

        return score(b) - score(a);
      });

      const file = flacs[0];

      const cleanTitle = file.name
        .replace(/\.flac$/i, "")
        .replace(/[_-]+/g, " ");

      tracks.push({
        id: encodeTrack(item.identifier, file.name),
        title: cleanTitle || item.title || "Unknown Track",
        artist: item.creator || "Unknown Artist",
        album: item.album || item.title || "",
        duration: Number(file.length) || 0,
        artworkURL: `${BASE}/services/img/${encodeURIComponent(item.identifier)}`,
        format: "flac",
        audioQuality: "LOSSLESS"
      });

    } catch (error) {
      console.error("Item skipped:", error.message);
    }

    if (tracks.length >= 10) break;
  }

  return tracks;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (url.pathname === "/") {
      return json(res, {
        service: "Archive Lossless",
        status: "online"
      });
    }

    if (url.pathname === "/health") {
      return json(res, {
        ok: true,
        service: "archive-lossless"
      });
    }

    if (url.pathname === "/manifest.json") {
      return json(res, manifest);
    }

    if (url.pathname === "/search") {
      const query = (url.searchParams.get("q") || "").trim();

      if (!query) {
        return json(res, { tracks: [] });
      }

      const tracks = await searchMusic(query);

      return json(res, { tracks });
    }

    if (url.pathname.startsWith("/stream/")) {
      const id = decodeURIComponent(
        url.pathname.slice("/stream/".length)
      );

      const { identifier, filename } = decodeTrack(id);

      if (!identifier || !filename || !filename.toLowerCase().endsWith(".flac")) {
        return json(res, { error: "Invalid FLAC track" }, 400);
      }

      const metaResponse = await fetch(
        `${BASE}/metadata/${encodeURIComponent(identifier)}`
      );

      if (!metaResponse.ok) {
        return json(res, { error: "Recording unavailable" }, 404);
      }

      const metadata = await metaResponse.json();

      if (!isAllowedLicense(metadata.metadata?.licenseurl)) {
        return json(res, { error: "License not verified" }, 403);
      }

      const fileExists = (metadata.files || []).some(
        file => file.name === filename &&
                file.name.toLowerCase().endsWith(".flac")
      );

      if (!fileExists) {
        return json(res, { error: "FLAC file not found" }, 404);
      }

      return json(res, {
        url: audioUrl(identifier, filename),
        format: "flac",
        quality: "Lossless FLAC",
        codec: "flac",
        container: "flac",
        manifest: "none",
        encrypted: false
      });
    }

    return json(res, { error: "Not found" }, 404);

  } catch (error) {
    console.error(error);

    return json(res, {
      error: "Server error",
      message: error.message
    }, 500);
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Archive Lossless running on port ${PORT}`);
});
