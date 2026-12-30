"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("ipc", {
  postMessage: (message) => ipcRenderer.send("ace", message),
  listen: (receive) => {
    ipcRenderer.on("ace", (_, message) => receive(message));
  },
});
