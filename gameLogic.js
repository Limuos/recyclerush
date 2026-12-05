import {db,loginPlayer,ref,get,push} from './firebase.js';
import {partyRef,changeParty} from './partyLogic.js';
async function edit(code,fn){const uid=await loginPlayer();return changeParty(code,p=>{if(p.hostId!==uid||p.status!=='waiting')return;return fn(p);});}
function valid(lat,lng){return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180;}
function inside(a,lat,lng){if(!a||!valid(lat,lng))return false;const rad=Math.PI/180;const h=Math.sin((lat-a.latitude)*rad/2)**2+Math.cos(lat*rad)*Math.cos(a.latitude*rad)*Math.sin((lng-a.longitude)*rad/2)**2;return 12742000*Math.asin(Math.sqrt(Math.min(1,h)))<=a.radius;}
export async function saveGameArea(code,latitude,longitude,radius){if(!valid(latitude,longitude)||!Number.isFinite(radius)||radius<=0)throw Error('Invalid area');await edit(code,p=>{const a={latitude,longitude,radius};if(Object.values(p.trashCans||{}).some(c=>!inside(a,c.latitude,c.longitude)))return;p.gameArea=a;return p;});}
export async function addTrashCan(code,latitude,longitude){const id=push(ref(db,`parties/${partyRef(code).key}/trashCans`)).key;await edit(code,p=>{if(!inside(p.gameArea,latitude,longitude))return;p.trashCans??={};p.trashCans[id]={id,latitude,longitude,qrTag:'',owner:'',health:0};return p;});return id;}
export async function moveTrashCan(code,id,latitude,longitude){await edit(code,p=>{const c=p.trashCans?.[id];if(!c||!inside(p.gameArea,latitude,longitude))return;Object.assign(c,{latitude,longitude});return p;});}
export async function deleteTrashCan(code,id){await edit(code,p=>{if(!p.trashCans?.[id])return;delete p.trashCans[id];return p;});}
export async function linkQRTag(code,id,tag){tag=tag.trim();if(!tag||tag.length>100)throw Error('Invalid tag');await edit(code,p=>{if(!p.trashCans?.[id]||Object.values(p.trashCans).some(c=>c.id!==id&&c.qrTag===tag))return;p.trashCans[id].qrTag=tag;return p;});}
export async function findTrashCan(code,tag){await loginPlayer();const p=(await get(partyRef(code))).val();return Object.values(p?.trashCans||{}).find(c=>c.qrTag&&c.qrTag===tag.trim())||null;}
// Demo only: call once after a confirmed deposit. No hardware verification yet.
export async function registerDeposit(code,id){const uid=await loginPlayer();await changeParty(code,p=>{const c=p.trashCans?.[id],player=p.players?.[uid];if(p.status!=='playing'||!c?.qrTag||!player)return;if(!c.owner){c.owner=uid;c.health=20;}else if(c.owner===uid)c.health=Math.min(100,c.health+20);else{c.health-=20;if(c.health<=0){c.owner=uid;c.health=20;}}player.points+=10;return p;});}
