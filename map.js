
import { loginPlayer } from "./firebase.js";

import {
    listenToParty,
    startGame
} from "./partyLogic.js";

import {
    saveGameArea,
    addTrashCan,
    moveTrashCan,
    deleteTrashCan,
    linkQRTag
} from "./gameLogic.js";

// Create the map, centred on Oakville
const map = L.map("map").setView(
    [43.4675, -79.6877],
    15
);

// Load OpenStreetMap tiles
L.tileLayer(
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
        maxZoom: 19,
        attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }
).addTo(map);

// Current game information
let playerId = null;
let partyCode = null;
let party = null;
let unsubscribe = null;

// Map information
let areaCircle = null;
let markers = L.layerGroup().addTo(map);
let mode = null;

// HTML elements
const $ = id => document.getElementById(id);

function setStatus(message) {
    $("status").textContent = message;
}

function canEdit() {
    return party &&
           party.hostId === playerId &&
           party.status === "waiting";
}

// Run an action and display any errors
async function runAction(action) {
    try {
        await action();
    } catch (error) {
        setStatus(error.message);
        console.error(error);
    }
}

// Connect to Firebase
runAction(async () => {
    playerId = await loginPlayer();
    // Reconnect to the saved game (created or joined on the Account tab)
    const saved = localStorage.getItem("partyCode");
    if (saved) {
        partyCode = saved;
        connectToParty(saved);
    } else {
        setStatus("Create or join a game on the Account tab.");
    }
});


// Receive live party updates
function connectToParty(code) {

    if (unsubscribe) {
        unsubscribe();
    }


    let firstUpdate = true;

    unsubscribe = listenToParty(code, data => {

        party = data;

        if (!party) return;

        $("partyInfo").textContent =
            "Game " + code + " · " + party.status;

        $("hostControls").hidden = !canEdit();

        if (!canEdit()) {
            mode = null;
        }

        renderMap();
        if (firstUpdate && party.gameArea) {
            map.fitBounds(areaCircle.getBounds());
        }

        firstUpdate = false;

    }, error => setStatus(error.message));

    setStatus("Connected to party " + code);
}


// Enter area selection mode
$("setArea").onclick = () => {

    if (!canEdit()) return;

    mode = "area";

    setStatus("Click the map to set the playing area.");
};

// Enter trash can placement mode
$("addPin").onclick = () => {

    if (!canEdit()) return;

    if (!party.gameArea) {
        setStatus("Set a playing area first.");
        return;
    }

    if (!nextTag()) {
        setStatus("Maximum of " + PRESET_TAGS.length + " trash cans reached.");
        return;
    }

    mode = "pin";

    setStatus("Click the map to place a trash can.");
};

// Handle clicks on the map
map.on("click", event => runAction(async () => {

    if (!canEdit()) return;

    const lat = event.latlng.lat;
    const lng = event.latlng.lng;

    if (mode === "area") {

        const radius = Number($("radius").value);

        if (radius < 50 || radius > 5000 ||
            !Number.isFinite(radius)) {
            throw new Error("Enter a radius of 50–5000 metres.");
        }

        await saveGameArea(
            partyCode,
            lat,
            lng,
            radius
        );

        mode = null;

        setStatus("Playing area saved.");
    }

    else if (mode === "pin") {

        const area = party.gameArea;

        const distance = map.distance(
            [area.latitude, area.longitude],
            [lat, lng]
        );

        if (distance > area.radius) {
            setStatus("Place the pin inside the playing area.");
            return;
        }

        const tag = nextTag();

        if (!tag) {
            mode = null;
            setStatus("Maximum of " + PRESET_TAGS.length + " trash cans reached.");
            return;
        }

        const id = await addTrashCan(partyCode, lat, lng);

        // Give the new can the next free preset tag (TAG001, TAG002, TAG003)
        await linkQRTag(partyCode, id, tag);

        mode = null;

        setStatus("Trash can added as " + tag + ".");
    }
}));


// The game uses three trash cans, each with a predetermined QR tag
const PRESET_TAGS = ["TAG001", "TAG002", "TAG003"];

// First preset tag not already used by a can (null if all three are taken)
function nextTag() {
    const used = Object.values(party?.trashCans || {}).map(c => c.qrTag);
    return PRESET_TAGS.find(t => !used.includes(t)) || null;
}

// Turn a tag into a QR code image (PNG data URL). The QR holds the tag text,
// which is exactly what the Scan tab looks up.
function makeQrPng(text) {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();

    const count = qr.getModuleCount();
    const cell = 10, margin = 4;
    const size = (count + margin * 2) * cell;

    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#000";

    for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
            if (qr.isDark(r, c)) {
                ctx.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
            }
        }
    }

    return canvas.toDataURL("image/png");
}

// Host-only list of every can's QR code, ready to download and print
function renderQrCodes() {

    const grid = $("qrGrid");
    grid.replaceChildren();

    const isHost = party && party.hostId === playerId;

    const cans = Object.values(party?.trashCans || {})
        .filter(c => c.qrTag)
        .sort((a, b) => a.qrTag.localeCompare(b.qrTag));

    $("qrCard").hidden = !(isHost && cans.length);
    if ($("qrCard").hidden) return;

    cans.forEach(can => {

        const link = document.createElement("a");
        link.href = makeQrPng(can.qrTag);
        link.download = can.qrTag + ".png";
        link.className = "qr-item";

        const img = document.createElement("img");
        img.src = link.href;
        img.alt = "QR code for " + can.qrTag;

        const label = document.createElement("span");
        label.textContent = can.qrTag;

        link.append(img, label);
        grid.append(link);
    });
}

function renderMap() {

    renderQrCodes();


    // Remove the old circle
    if (areaCircle) {
        map.removeLayer(areaCircle);
        areaCircle = null;
    }

    // Draw the playing area
    if (party.gameArea) {

        const area = party.gameArea;

        areaCircle = L.circle(
            [area.latitude, area.longitude],
            {
                radius: area.radius,
                color: "#3478c5",
                fillOpacity: 0.1,
                interactive: false
            }
        ).addTo(map);
    }

    // Remove old markers
    markers.clearLayers();

    // Draw every trash can in Firebase
    const trashCans = Object.values(
        party.trashCans || {}
    );

    trashCans.forEach(can => {

        let color = "#808080";

        if (can.owner === playerId) {
            color = "#0a7a22";
        }
        else if (can.owner) {
            color = "#C00000";
        }

        const icon = L.divIcon({
            className: "trash-pin",
            html: `<svg viewBox="0 0 32 36" style="fill:${color}"><use href="#trash"/></svg>`,
            iconSize: [32, 36],
            iconAnchor: [16, 18],
            popupAnchor: [0, -20]
        });

        const marker = L.marker(
            [can.latitude, can.longitude],
            {
                icon: icon,
                draggable: canEdit()
            }
        ).addTo(markers);

        marker.bindPopup(createPopup(can), {
            className: can.owner === playerId ? "bubble-you"
                     : can.owner ? "bubble-enemy" : "bubble-free",
            closeButton: false
        });

        // Save the new location after dragging
        marker.on("dragend", async () => {

            const position = marker.getLatLng();

            try {
                await moveTrashCan(
                    partyCode,
                    can.id,
                    position.lat,
                    position.lng
                );

                setStatus("Trash can moved.");

            } catch (error) {

                marker.setLatLng([
                    can.latitude,
                    can.longitude
                ]);

                setStatus(error.message);
            }
        });
    });
}


function createPopup(can) {

    const container = document.createElement("div");

    const line = (text, cls) => {
        const p = document.createElement("p");
        p.textContent = text;
        if (cls) p.className = cls;
        return p;
    };

    container.append(line("HP: " + (can.health || 0) + "/100", "hp"));

    if (can.owner) {
        const name = can.owner === playerId
            ? "you"
            : (party.players?.[can.owner]?.username || "unknown");
        container.append(line("Occupied by:"), line(name));
    } else {
        container.append(line("Unclaimed"));
    }

    if (canEdit()) {
        container.append(line("QR: " + (can.qrTag || "not linked")));
    }

    if (canEdit()) {

        const linkButton = document.createElement("button");

        linkButton.textContent = "Link QR tag";

        linkButton.onclick = () => runAction(async () => {

            const qrTag = prompt(
                "Enter the QR tag:",
                can.qrTag || ""
            );

            if (!qrTag) return;

            await linkQRTag(
                partyCode,
                can.id,
                qrTag
            );

            setStatus("QR tag linked.");
        });

        const deleteButton = document.createElement("button");

        deleteButton.textContent = "Delete pin";

        deleteButton.onclick = () => runAction(async () => {

            if (!confirm("Delete this trash can?")) return;

            await deleteTrashCan(
                partyCode,
                can.id
            );

            setStatus("Trash can deleted.");
        });

        container.append(linkButton, deleteButton);
    }

    return container;
}


// Start the game
$("startGame").onclick = () => runAction(async () => {

    if (!canEdit()) return;

    await startGame(partyCode);

    mode = null;

    setStatus("Game started!");
});

// Stop listening and clear the map when the player leaves a game
function disconnectFromParty() {
    if (unsubscribe) unsubscribe();
    unsubscribe = null;
    party = null;
    partyCode = null;
    mode = null;

    if (areaCircle) {
        map.removeLayer(areaCircle);
        areaCircle = null;
    }

    markers.clearLayers();
    $("hostControls").hidden = true;
    $("qrCard").hidden = true;
    $("partyInfo").textContent = "";
    setStatus("Create or join a game on the Account tab.");
}

// The Account tab saves/clears the game code, so follow it
window.addEventListener("storage", event => {
    if (event.key !== "partyCode") return;

    if (event.newValue) {
        partyCode = event.newValue;
        connectToParty(event.newValue);
    } else {
        disconnectFromParty();
    }
});

// Re-measure the map whenever this tab is shown again
window.addEventListener("message", event => {
    if (event.origin === location.origin && event.data?.type === "tab") {
        setTimeout(() => map.invalidateSize(), 50);
    }
});
