import test from "node:test";
import assert from "node:assert/strict";
import { app, createAdminToken, readDb, writeDb } from "./index.js";

test("SoldOut 1. PATCH /tracks/:id toggles isSoldOut, keeps demo audioUrl playable, and blocks checkout & free download", async () => {
  const server = app.listen(0);
  const port = server.address().port;
  const originalDbSnapshot = JSON.parse(JSON.stringify(readDb()));

  try {
    const db = readDb();
    const token = createAdminToken(db);

    const createPaid = await fetch(`http://localhost:${port}/tracks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        title: "Test SoldOut Paid Track",
        album: "Single",
        genre: "House",
        cover: "https://example.com/cover.jpg",
        audioUrl: "https://example.com/demo.mp3",
        duration: 180,
        price: 200000,
        isSoldOut: false
      })
    });
    assert.equal(createPaid.status, 201);
    const paidTrack = await createPaid.json();

    const patchRes = await fetch(`http://localhost:${port}/tracks/${encodeURIComponent(paidTrack.id)}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ isSoldOut: true })
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.isSoldOut, true);

    // Public /tracks still includes isSoldOut=true and a playable stream URL for demo
    const publicTracksRes = await fetch(`http://localhost:${port}/tracks`);
    assert.equal(publicTracksRes.status, 200);
    const publicTracks = await publicTracksRes.json();
    const publicTrack = publicTracks.find((t) => t.id === paidTrack.id);
    assert.ok(publicTrack);
    assert.equal(publicTrack.isSoldOut, true);
    assert.ok(publicTrack.audioUrl && publicTrack.audioUrl.includes("/v2/media/stream/"));

    // POST /orders rejects sold out track with 409
    const orderRes = await fetch(`http://localhost:${port}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trackId: paidTrack.id })
    });
    assert.equal(orderRes.status, 409);

    // POST /paypal/create-order rejects sold out track with 409
    const ppRes = await fetch(`http://localhost:${port}/paypal/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trackId: paidTrack.id })
    });
    assert.equal(ppRes.status, 409);

    // Free track marked sold out cannot be free-downloaded
    const createFree = await fetch(`http://localhost:${port}/tracks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        title: "Test SoldOut Free Track",
        album: "Single",
        genre: "House",
        cover: "https://example.com/cover.jpg",
        audioUrl: "https://example.com/free.mp3",
        duration: 180,
        price: 0,
        isSoldOut: true
      })
    });
    assert.equal(createFree.status, 201);
    const freeTrack = await createFree.json();

    const freeDlRes = await fetch(`http://localhost:${port}/tracks/${encodeURIComponent(freeTrack.id)}/free-download`);
    assert.equal(freeDlRes.status, 403);
  } finally {
    await writeDb(originalDbSnapshot);
    server.close();
  }
});
