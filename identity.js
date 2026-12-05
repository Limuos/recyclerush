// Gives every player a predetermined name: colour + animal + 2 digits (e.g. yellowpenguin73).
// Generated once, then saved so it stays the same on every tab.
const COLORS = ["red", "orange", "yellow", "green", "blue", "purple", "pink", "teal", "silver", "golden", "crimson", "indigo"];
const ANIMALS = ["penguin", "otter", "fox", "panda", "koala", "owl", "turtle", "frog", "raccoon", "hedgehog", "moose", "beaver", "falcon", "dolphin", "squirrel", "lynx"];

const pick = list => list[Math.floor(Math.random() * list.length)];

export function getUsername() {
    let name = localStorage.getItem("username");
    if (!name) {
        const digits = String(10 + Math.floor(Math.random() * 90));
        name = pick(COLORS) + pick(ANIMALS) + digits;
        localStorage.setItem("username", name);
    }
    return name;
}
