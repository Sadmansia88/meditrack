// Copies the web app into www/, then creates and adjusts the Android project. Run: npm ci && npm run build
import {cpSync,rmSync,mkdirSync,readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs';
import {execSync} from 'node:child_process';
const edit=(f,pairs)=>{let s=readFileSync(f,'utf8');for(const [a,b] of pairs){if(!s.match(a))throw new Error(`${f}: cannot find ${a}`);s=s.replace(a,b)}writeFileSync(f,s)};
rmSync('www',{recursive:true,force:true});mkdirSync('www');
for(const f of ['index.html','app.js','strings.js','medicines.js','medicines.json'])cpSync(`../${f}`,`www/${f}`);
cpSync('native.js','www/native.js');cpSync('node_modules/@capacitor/core/dist/capacitor.js','www/capacitor.js');
edit('www/index.html',[['<script src="pwa.js"></script>','<script src="capacitor.js"></script><script src="native.js"></script>']]);
rmSync('android',{recursive:true,force:true});execSync('npx cap add android',{stdio:'inherit'});
const res='android/app/src/main/res';
for(const d of readdirSync(res)){for(const f of ['splash.png','ic_launcher.png','ic_launcher_round.png','ic_launcher_foreground.png'])rmSync(`${res}/${d}/${f}`,{force:true})}
for(const f of ['drawable/ic_launcher_background.xml','drawable-v24/ic_launcher_foreground.xml'])if(existsSync(`${res}/${f}`))rmSync(`${res}/${f}`);
cpSync('res',res,{recursive:true});
edit('android/app/src/main/AndroidManifest.xml',[['android:allowBackup="true"','android:allowBackup="false"'],['</manifest>','    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" android:maxSdkVersion="32" />\n    <uses-permission android:name="android.permission.USE_EXACT_ALARM" />\n</manifest>']]);
const n=process.env.BUILD_NUMBER||'1';
edit('android/app/build.gradle',[[/versionCode \d+/,`versionCode ${n}`],[/versionName "[^"]*"/,`versionName "1.0.${n}"`]]);
