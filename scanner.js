
import { loginPlayer } from "./firebase.js";

import {
    joinParty,
    listenToParty
} from "./partyLogic.js";

import {
    findTrashCan,
    registerDeposit
} from "./gameLogic.js";

let playerId = null;
let partyCode = null;
let party = null;
let selectedCanId = null;
let unsubscribe = null;

let scanner = null;
let cameraRunning = false;
let processingScan = false;

const $ = id => document.getElementById(id);

function setStatus(message) {
    $("status").textContent = message;
}

async function runAction(action) {
    try {
        await action();
    } catch (error) {
        setStatus(error.message || String(error));
        console.error(error);
    }
}

// Connect to Firebase

runAction(async () => {
    await loginPlayer();
    setStatus("Connected to Firebase.");
});

// Connect to an existing party

$("joinParty").onclick = () => runAction(async () => {

    const username = $("username").value.trim();
    const code = $("partyCode").value.trim().toUpperCase();

    if (!username || !code) {
        throw new Error("Enter a username and party code.");
    }

    await joinParty(code, username);

    if (unsubscribe) {
        unsubscribe();
    }

    partyCode = code;
    party = null;
    selectedCanId = null;

    $("trashCanInfo").hidden = true;

    unsubscribe = listenToParty(code, data => {

        party = data;

        if (!party) {
            setStatus("Party not found.");
            return;
        }

        $("partyInfo").textContent =
            `Party: ${code} | Status: ${party.status}`;

        renderTrashCan();
    });

    setStatus("Connected to party " + code);
});

// Generate a QR code

$("generateQR").onclick = () => runAction(async () => {

    const tag = $("qrTag").value.trim();

    if (!tag) {
        throw new Error("Enter a QR tag.");
    }

    $("qrcode").innerHTML = "";

    new QRCode($("qrcode"), {
        text: tag,
        width: 220,
        height: 220,
        correctLevel: QRCode.CorrectLevel.M
    });

    setStatus("Generated QR code for " + tag);
});

// Find a trash can using its QR tag

async function processTag(tag) {

    if (!partyCode) {
        throw new Error("Connect to a party first.");
    }

    const can = await findTrashCan(
        partyCode,
        tag.trim()
    );

    if (!can) {
        selectedCanId = null;
        $("trashCanInfo").hidden = true;

        throw new Error(
            "No trash can is linked to " + tag
        );
    }

    selectedCanId = can.id;

    renderTrashCan();

    setStatus("Trash can detected: " + tag);
}

// Display the selected trash can

function renderTrashCan() {

    const can = party?.trashCans?.[selectedCanId];

    if (!can) {
        $("trashCanInfo").hidden = true;
        return;
    }

    const ownerName =
        party.players?.[can.owner]?.username
        || "Unclaimed";

    $("trashCanInfo").hidden = false;

    $("detectedTag").textContent =
        "QR Tag: " + can.qrTag;

    $("owner").textContent =
        "Owner: " + ownerName;

    $("health").textContent =
        "Health: " + can.health + "/100";

    $("deposit").disabled =
        party.status !== "playing";
}

// Manual QR testing

$("findTag").onclick = () => runAction(async () => {

    const tag = $("manualTag").value.trim();

    if (!tag) {
        throw new Error("Enter a QR tag.");
    }

    await processTag(tag);
});

// Start camera

$("startScanner").onclick = () => runAction(async () => {

    if (!partyCode) {
        throw new Error("Connect to a party first.");
    }

    if (cameraRunning) {
        return;
    }

    $("startScanner").disabled = true;

    try {

        scanner = new Html5Qrcode("reader");

        await scanner.start(
            { facingMode: "environment" },
            {
                fps: 10,
                qrbox: {
                    width: 200,
                    height: 200
                }
            },
            async decodedText => {

                if (processingScan || !cameraRunning) {
                    return;
                }

                processingScan = true;

                try {

                    await stopCamera();
                    await processTag(decodedText);

                } catch (error) {

                    setStatus(error.message);

                } finally {

                    processingScan = false;

                }
            },
            () => {}
        );

        cameraRunning = true;

        setStatus("Camera started. Scan a QR code.");

    } catch (error) {

        $("startScanner").disabled = false;
        scanner = null;
        throw error;

    }
});

// Stop camera

async function stopCamera() {

    if (scanner && cameraRunning) {

        await scanner.stop();

        scanner.clear();

        cameraRunning = false;
        scanner = null;

        $("startScanner").disabled = false;
    }
}

$("stopScanner").onclick = () => runAction(async () => {

    await stopCamera();

    setStatus("Camera stopped.");
});

// Simulate a physical deposit

$("deposit").onclick = () => runAction(async () => {

    if (!partyCode || !selectedCanId) {
        throw new Error("Scan a trash can first.");
    }

    $("deposit").disabled = true;

    try {

        await registerDeposit(
            partyCode,
            selectedCanId
        );

        setStatus("Deposit registered successfully!");

    } finally {

        renderTrashCan();

    }
});
