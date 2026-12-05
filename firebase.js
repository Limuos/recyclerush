import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import { getDatabase } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js';
const app = initializeApp({apiKey:'AIzaSyCccasDzRaq7h3tRqHhjwpWsmClvkihDyw',authDomain:'placeholder-118e2.firebaseapp.com',databaseURL:'https://placeholder-118e2-default-rtdb.firebaseio.com/',projectId:'placeholder-118e2',storageBucket:'placeholder-118e2.firebasestorage.app',messagingSenderId:'419539311768',appId:'1:419539311768:web:9457a8e2b1d0625c70c4ed'});
export const db=getDatabase(app), auth=getAuth(app);
let pending;
export function loginPlayer(){return pending ??= (async()=>{await auth.authStateReady();return auth.currentUser?.uid || (await signInAnonymously(auth)).user.uid;})().catch(e=>{pending=null;throw e;});}
export {ref,get,set,update,onValue,runTransaction,push,remove} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js';
