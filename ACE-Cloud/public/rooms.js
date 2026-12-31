// Projects share a group key. Bind ciphertext to the author authenticated by the relay.
export function createRooms({ $, api, crypt, link }) {
  let session, pc, media, call, pen;
  const canvas = $("sketch");
  $("stream").onloadedmetadata = () => {
    if ($("stream").srcObject) $("stream").dataset.live = "true";
  };
  const warn = (e) => {
    $("status").textContent = e.message;
  };
  function stop() {
    pc?.close();
    pc = null;
    media?.getTracks().forEach((t) => t.stop());
    media = null;
    call = null;
    delete $("stream").dataset.live;
    $("stream").srcObject = null;
    $("offer").replaceChildren();
  }
  function leave() {
    if (!session) return;
    clearInterval(session.timer);
    session = null;
    pen = null;
    stop();
  }
  window.addEventListener("pagehide", leave);
  const aad = (channel, id, nonce) =>
    "room/" + channel + "/" + id + "/" + nonce;
  async function publish(data, channel = session.channel) {
    const { id, reader } = session;
    if (reader) throw Error("Lecture seule pour cet appareil.");
    const nonce = crypto.randomUUID();
    const body = await crypt(aad(channel, id, nonce), 1, data, true);
    if (session?.id !== id) return;
    await api({ op: "room-post", channel, nonce, body });
    await poll(session);
  }
  const elem = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  function draw(points) {
    const ctx = canvas.getContext("2d");
    if (!ctx || !Array.isArray(points)) return;
    ctx.strokeStyle = "#195780";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const point of points.slice(0, 500)) {
      if (!Array.isArray(point) || !point.every(Number.isFinite)) return;
      ctx.lineTo(point[0], point[1]);
    }
    ctx.stroke();
  }
  function display(room, event, item) {
    if (!item || typeof item !== "object") return;
    const name =
      room.devices.find((d) => d.id === event.author)?.name || "Ancien membre";
    if (item.kind === "stroke") draw(item.points);
    if (item.kind === "wipe")
      canvas.getContext("2d")?.clearRect(0, 0, 720, 310);
    const box = elem("article", "");
    box.append(
      elem(
        "small",
        name +
          " · " +
          new Date(event.stamp).toLocaleString() +
          " · v" +
          event.seq,
      ),
    );
    const title = {
      note: "Note",
      chat: "Discussion",
      comment: "Commentaire",
      slide: "Présentation",
      stroke: "Dessin",
      wipe: "Tableau effacé",
      app: "Mini-app",
    }[item.kind];
    if (typeof title !== "string") return;
    box.append(
      elem("p", title + " · " + String(item.text || "").slice(0, 1800)),
    );
    if (item.url) {
      const a = elem("a", link(item.url));
      a.href = link(item.url);
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      box.append(a);
    }
    if (item.kind === "app" && item.app?.schema === "ace.creator/1") {
      const save = elem("button", "Télécharger le projet JSON");
      save.onclick = () => {
        const a = elem("a", "");
        a.download = "ACE-Store.json";
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify(item.app)], { type: "application/json" }),
        );
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      };
      box.append(save);
    }
    if (["note", "slide", "comment"].includes(item.kind)) {
      const stage = $("room-stage");
      stage.hidden = false;
      stage.replaceChildren(box.cloneNode(true));
    }
    $("log").prepend(box);
    if ($("log").childElementCount > 200) $("log").lastChild.remove();
  }
  async function poll(room) {
    if (!room || room.busy || room !== session) return;
    room.busy = true;
    try {
      for (const channel of [room.channel, "meet"]) {
        const result = await api({
          op: "room-feed",
          channel,
          after: room.cursor[channel] || 0,
        });
        if (session !== room) return;
        for (const event of result.events) {
          try {
            const item = await crypt(
              aad(channel, event.author, event.nonce),
              1,
              event.body,
              false,
            );
            if (session !== room) return;
            if (channel === "meet") await signal(room, event, item);
            else display(room, event, item);
          } catch {
            room.unreadable = true;
          }
          room.cursor[channel] = event.seq;
        }
      }
      $("status").textContent = room.unreadable
        ? "Événement illisible ignoré"
        : room.reader
          ? "Lecture seule"
          : "Rooms · connecté";
    } finally {
      room.busy = false;
    }
  }
  async function enter() {
    leave();
    const room = (session = {
      channel: $("space").value,
      cursor: {},
      start: Date.now(),
    });
    $("log").replaceChildren();
    $("room-stage").hidden = true;
    canvas.getContext("2d")?.clearRect(0, 0, 720, 310);
    const info = await api({ op: "list" });
    if (room !== session) return;
    Object.assign(room, info);
    room.reader = info.devices.find((d) => d.id === info.id)?.reader;
    $("peer").replaceChildren(
      ...info.devices
        .filter((d) => d.id !== info.id && !d.reader)
        .map((d) => new Option(d.name, d.id)),
    );
    await poll(room);
    if (room === session)
      room.timer = setInterval(() => {
        if (!document.hidden || pc)
          poll(room).catch((e) => {
            stop();
            warn(e);
          });
      }, 1500);
  }
  $("space").onchange = () => enter().catch(warn);
  $("speak").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target.elements;
    let url = "";
    try {
      if (f.url.value) url = link(f.url.value);
    } catch (e) {
      warn(e);
      return;
    }
    if (f.kind.value === "comment" && !url)
      return warn(Error("Indique une page à commenter."));
    publish({ kind: f.kind.value, url, text: f.text.value.trim() })
      .then(() => {
        f.text.value = "";
      })
      .catch(warn);
  };
  $("publish-tool").onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 42000) throw Error("42 Ko maximum");
      const app = JSON.parse(await file.text());
      if (app.schema !== "ace.creator/1" || typeof app.name !== "string")
        throw Error("Projet ACE Creator attendu.");
      if (confirm("Publier le projet complet dans le Store de ce groupe ?"))
        await publish({ kind: "app", app, text: app.name }, "studio");
    } catch (e) {
      warn(e);
    }
  };
  const point = (e) => [
    Math.round((e.offsetX * 720) / canvas.clientWidth),
    Math.round((e.offsetY * 310) / canvas.clientHeight),
  ];
  canvas.onpointerdown = (e) => {
    if (session?.reader) return;
    canvas.setPointerCapture(e.pointerId);
    pen = [point(e)];
  };
  canvas.onpointermove = (e) => {
    if (pen && pen.length < 500) {
      pen.push(point(e));
      draw(pen.slice(-2));
    }
  };
  canvas.onpointercancel = () => {
    pen = null;
  };
  canvas.onpointerup = () => {
    if (pen) publish({ kind: "stroke", points: pen }).catch(warn);
    pen = null;
  };
  $("wipe").onclick = () => {
    if (confirm("Effacer le dessin pour ce groupe ?"))
      publish({ kind: "wipe" }).catch(warn);
  };

  // Direct calls use full SDP after ICE gathering. No camera or microphone on entry.
  async function connect(peer, id, kind, offer) {
    const room = session;
    if (!peer || !room || room.reader)
      throw Error("Sélectionne un membre autorisé.");
    stop();
    const state = (call = { peer, id, kind });
    const connection = (pc = new RTCPeerConnection({ iceServers: [] }));
    connection.ontrack = (e) => {
      $("stream").srcObject = e.streams[0];
    };
    connection.onconnectionstatechange = () => {
      if (
        connection === pc &&
        ["failed", "closed"].includes(connection.connectionState)
      )
        stop();
    };
    if (kind === "camera" || !offer) {
      const stream =
        kind === "camera"
          ? await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: true,
            })
          : await navigator.mediaDevices.getDisplayMedia({ video: true });
      if (room !== session || state !== call) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      media = stream;
      for (const track of stream.getTracks()) {
        track.onended = () => {
          if (state === call) hangup();
        };
        connection.addTrack(track, stream);
      }
    }
    if (offer) await connection.setRemoteDescription(offer);
    await connection.setLocalDescription(
      offer ? await connection.createAnswer() : await connection.createOffer(),
    );
    if (connection.iceGatheringState !== "complete")
      await new Promise((resolve) => {
        connection.onicegatheringstatechange = () => {
          if (connection.iceGatheringState === "complete") resolve();
        };
        setTimeout(resolve, 4000);
      });
    if (state === call)
      await publish(
        { to: peer, id, kind, sdp: connection.localDescription.toJSON() },
        "meet",
      );
  }
  async function signal(room, event, item) {
    if (item.to !== room.id || event.stamp < room.start - 10000) return;
    if (call?.peer === event.author && call.id === item.id) {
      if (item.stop) stop();
      else if (item.sdp?.type === "answer")
        await pc.setRemoteDescription(item.sdp);
    } else if (
      !pc &&
      item.sdp?.type === "offer" &&
      ["camera", "screen"].includes(item.kind)
    ) {
      const sender = room.devices.find((d) => d.id === event.author);
      if (!sender) return;
      const accept = elem(
        "button",
        (item.kind === "camera"
          ? "Accepter caméra et micro · "
          : "Voir l’écran · ") + sender.name,
      );
      accept.onclick = () =>
        connect(event.author, item.id, item.kind, item.sdp).catch(failed);
      const decline = elem("button", "Refuser");
      decline.onclick = () => {
        $("offer").replaceChildren();
        publish({ to: event.author, id: item.id, stop: true }, "meet").catch(
          warn,
        );
      };
      $("offer").replaceChildren(accept, decline);
    }
  }
  function failed(e) {
    stop();
    warn(e);
  }
  function hangup() {
    const prev = call;
    stop();
    if (prev && session)
      publish({ to: prev.peer, id: prev.id, stop: true }, "meet").catch(warn);
  }
  $("call").onclick = () =>
    connect($("peer").value, crypto.randomUUID(), "camera").catch(failed);
  $("share-screen").onclick = () =>
    connect($("peer").value, crypto.randomUUID(), "screen").catch(failed);
  $("hangup").onclick = hangup;
  return { enter, leave };
}
