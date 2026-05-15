// _worker.js - Cloudflare Workers / Pages Functions 单文件版
// 说明：使用 KV 绑定名 music_kv。默认密码可在下方修改，也可用环境变量 ADMIN_PASSWORD 覆盖。

const DEFAULT_ADMIN_PASSWORD = "ww1234";
const MAX_AUDIO_BYTES = 24 * 1024 * 1024; // KV 单个 value 建议控制在 25MiB 以下
const META_PREFIX = "meta_";

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" fill="#8b5cf6"/><text x="50" y="67" text-anchor="middle" fill="white" font-size="50" font-family="Arial">🎵</text></svg>`;

const COMMON_FORM_STYLE = `<style>
*{margin:0;padding:0;box-sizing:border-box;-webkit-tap-highlight-color:transparent;}
body{background:#0a0c15;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0;padding:16px;color:#eef2ff;}
.card{background:#11131f;border-radius:28px;padding:28px 24px;width:100%;max-width:420px;border:1px solid #334155;box-shadow:0 20px 50px rgba(0,0,0,.25);}
h2{color:#eef2ff;margin-bottom:20px;font-size:1.6rem;text-align:center;}
input{width:100%;padding:14px 16px;margin:10px 0;border-radius:60px;background:#1e293b;border:1px solid transparent;color:white;font-size:1rem;outline:none;}
input:focus{border-color:#3b82f6;}
button,.back{border:none;padding:14px;border-radius:60px;color:white;cursor:pointer;width:100%;font-size:1rem;text-align:center;display:block;text-decoration:none;}
button{background:#3b82f6;margin-top:10px;}
button.secondary,.back{background:#334155;margin-top:12px;}
.preview{text-align:center;margin:18px 0;padding:16px;background:#0a0c15;border-radius:20px;}
.preview img{width:84px;height:84px;object-fit:cover;border-radius:20px;background:#1e293b;}
.hint{font-size:.75rem;color:#94a3b8;line-height:1.6;margin-top:8px;text-align:center;}
.toast{position:fixed;bottom:30px;left:50%;transform:translateX(-50%);background:#1e293b;color:#bef264;padding:10px 24px;border-radius:60px;font-size:.85rem;display:none;z-index:1100;max-width:90vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
</style>`;

const ADMIN_PAGE = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=yes, viewport-fit=cover">
<title>修改密码</title>
${COMMON_FORM_STYLE}
</head>
<body>
<div class="card">
  <h2>🔐 修改密码</h2>
  <input type="password" id="oldPwd" placeholder="当前密码" autocomplete="current-password">
  <input type="password" id="newPwd" placeholder="新密码，至少 4 位" autocomplete="new-password">
  <input type="password" id="confirmPwd" placeholder="确认新密码" autocomplete="new-password">
  <button id="saveBtn">保存</button>
  <a href="/" class="back">← 返回首页</a>
</div>
<div id="toast" class="toast"></div>
<script>
const $ = id => document.getElementById(id);
function showToast(msg){const t=$('toast');t.innerText=msg;t.style.display='block';setTimeout(()=>t.style.display='none',2200);}
async function postJson(url, body){const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return res.json();}
async function save(){
  const old=$('oldPwd').value.trim();
  const newPwd=$('newPwd').value.trim();
  const confirmPwd=$('confirmPwd').value.trim();
  if(!old||!newPwd||!confirmPwd){showToast('请填写完整');return;}
  if(newPwd.length<4){showToast('新密码至少 4 位');return;}
  if(newPwd!==confirmPwd){showToast('两次新密码不一致');return;}
  try{
    const data=await postJson('/api/admin/password',{old,newPassword:newPwd});
    if(data.success){showToast('修改成功');setTimeout(()=>{location.href='/';},1200);}
    else showToast(data.error||'修改失败');
  }catch(e){showToast('网络错误，修改失败');}
}
$('saveBtn').onclick=save;
document.addEventListener('keydown',e=>{if(e.key==='Enter')save();});
</script>
</body>
</html>`;

const PICTURE_PAGE = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=yes, viewport-fit=cover">
<title>更换 Logo</title>
${COMMON_FORM_STYLE}
</head>
<body>
<div class="card">
  <h2>🖼️ 更换 Logo</h2>
  <input type="url" id="logoUrl" placeholder="Logo 图片地址，例如 https://...">
  <input type="url" id="logoLink" placeholder="点击 Logo 跳转链接，可留空">
  <input type="password" id="password" placeholder="管理员密码" autocomplete="current-password">
  <div class="preview"><span style="color:#94a3b8;">预览：</span><br><br><img id="preview" src="https://picsum.photos/id/20/100/100" alt="Logo 预览"></div>
  <button id="saveBtn">保存</button>
  <button id="resetBtn" class="secondary">恢复默认</button>
  <p class="hint">仅允许 http/https 外链。保存与恢复默认均需要管理员密码。</p>
  <a href="/" class="back">← 返回首页</a>
</div>
<div id="toast" class="toast"></div>
<script>
const $ = id => document.getElementById(id);
function showToast(msg){const t=$('toast');t.innerText=msg;t.style.display='block';setTimeout(()=>t.style.display='none',2200);}
function updatePreview(){const url=$('logoUrl').value.trim();$('preview').src=url||'https://picsum.photos/id/20/100/100';}
async function postJson(url, body){const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return res.json();}
async function load(){
  try{
    const res=await fetch('/api/logo/get');
    const data=await res.json();
    if(data.success&&data.config){$('logoUrl').value=data.config.imgUrl||'';$('logoLink').value=data.config.linkUrl||'';updatePreview();}
  }catch(e){showToast('Logo 配置读取失败');}
}
async function save(){
  const imgUrl=$('logoUrl').value.trim();
  const linkUrl=$('logoLink').value.trim();
  const password=$('password').value;
  if(!password){showToast('请输入管理员密码');return;}
  try{
    const data=await postJson('/api/logo/save',{imgUrl,linkUrl,password});
    showToast(data.success?'保存成功':(data.error||'保存失败'));
  }catch(e){showToast('保存失败');}
}
async function reset(){
  const password=$('password').value;
  if(!password){showToast('请输入管理员密码');return;}
  try{
    const data=await postJson('/api/logo/reset',{password});
    if(data.success){$('logoUrl').value='';$('logoLink').value='';updatePreview();showToast('已恢复默认');}
    else showToast(data.error||'恢复失败');
  }catch(e){showToast('恢复失败');}
}
$('logoUrl').oninput=updatePreview;
$('saveBtn').onclick=save;
$('resetBtn').onclick=reset;
load();
</script>
</body>
</html>`;

const HTML_CONTENT = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=yes, viewport-fit=cover">
<title>云音盒 · 音乐收藏家</title>
<link rel="icon" type="image/svg+xml" href="/favicon.ico">
<style>
*{margin:0;padding:0;box-sizing:border-box;-webkit-tap-highlight-color:transparent;}
body{background:linear-gradient(135deg,#0a0c15 0%,#1a1d2e 100%);font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',sans-serif;color:#eef2ff;min-height:100vh;padding:20px;}
button{font:inherit;}
.header{text-align:center;margin-bottom:25px;}
.header h1{font-size:1.8rem;background:linear-gradient(135deg,#c084fc,#60a5fa);-webkit-background-clip:text;background-clip:text;color:transparent;letter-spacing:2px;}
.header-links{display:flex;justify-content:center;gap:18px;flex-wrap:wrap;margin-top:8px;}
.header-link{font-size:18px;font-weight:700;cursor:pointer;color:#e5e7eb;text-decoration:none;}
.header-link.red{color:#ef4444;}
.logo-area{position:fixed;top:15px;left:15px;z-index:100;}
.logo-img{width:60px;height:60px;border-radius:16px;object-fit:cover;box-shadow:0 4px 12px rgba(0,0,0,.3);background:#111827;}
.top-row{display:flex;gap:15px;margin-bottom:25px;flex-wrap:wrap;}
.upload-card,.player-card{background:rgba(18,20,32,.6);backdrop-filter:blur(10px);border-radius:20px;border:1px solid rgba(255,255,255,.05);}
.upload-card{flex:1;min-width:200px;padding:14px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;}
.upload-btn{background:linear-gradient(135deg,#8b5cf6,#3b82f6);border:none;padding:10px 24px;border-radius:40px;font-weight:600;color:white;cursor:pointer;font-size:.9rem;white-space:nowrap;}
.upload-note{font-size:.7rem;color:#6b7280;}
#fileInput{display:none;}
.player-card{flex:2;min-width:280px;padding:12px 20px;display:flex;align-items:center;gap:15px;flex-wrap:wrap;}
.track-info{flex:1;min-width:120px;}
.track-title{font-size:.95rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.track-artist{font-size:.7rem;color:#a78bfa;}
.progress-area{flex:2;min-width:130px;}
.progress-bg{background:#2d2a3e;height:6px;border-radius:10px;cursor:pointer;overflow:hidden;}
.progress-fill{background:linear-gradient(90deg,#c084fc,#60a5fa);width:0%;height:100%;border-radius:10px;}
.time-row{display:flex;justify-content:space-between;font-size:.65rem;margin-top:5px;color:#9ca3af;}
.controls{display:flex;gap:8px;}
.ctrl-btn{background:#1e1b2e;border:none;width:36px;height:36px;border-radius:50%;font-size:.9rem;color:white;cursor:pointer;}
.play-btn{background:#8b5cf6;width:44px;height:44px;font-size:1.1rem;}
.mode-bar{display:flex;justify-content:center;gap:15px;margin-bottom:25px;}
.mode-btn{background:#1e293b;border:none;padding:8px 28px;border-radius:40px;color:#cbd5e1;cursor:pointer;font-size:.85rem;}
.mode-btn.active{background:#3b82f6;color:white;box-shadow:0 0 8px #3b82f6;}
.music-section{margin-top:10px;}
.music-section h3{font-size:1rem;margin-bottom:15px;color:#cbd5e1;}
.music-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;}
.music-item{background:#11131f;border-radius:14px;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;border:1px solid #1f2937;transition:.2s;gap:10px;}
.music-item:hover{background:#1a1d2e;transform:translateY(-2px);}
.music-name{flex:1;font-size:.85rem;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.music-actions{display:flex;gap:8px;flex-shrink:0;}
.icon-btn{background:none;border:none;font-size:1rem;cursor:pointer;color:#cbd5e1;padding:5px 8px;border-radius:8px;}
.download-btn{color:#60a5fa;}.download-btn:hover{background:rgba(96,165,250,.2);}
.delete-btn{color:#f87171;}.delete-btn:hover{background:rgba(248,113,113,.2);}
.modal{display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,.85);align-items:center;justify-content:center;z-index:1000;padding:16px;}
.modal-content{background:#0f111f;border-radius:28px;padding:28px 24px;width:90%;max-width:320px;text-align:center;border:1px solid #334155;}
.modal-content h3{font-size:1.3rem;margin-bottom:8px;}
.modal-content p{color:#cbd5e1;font-size:.9rem;}
.modal-content input{width:100%;padding:14px;margin:15px 0;border-radius:60px;background:#1e293b;border:none;color:white;font-size:1rem;text-align:center;outline:none;}
.modal-content button{background:#3b82f6;border:none;padding:10px 24px;border-radius:60px;color:white;margin:5px;cursor:pointer;}
.modal-content button.cancel{background:#334155;}
.toast{position:fixed;bottom:30px;left:50%;transform:translateX(-50%);background:#1e293b;color:#bef264;padding:10px 24px;border-radius:60px;font-size:.85rem;display:none;z-index:1100;max-width:90vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.empty{grid-column:1/-1;text-align:center;color:#6b7280;padding:40px;background:#11131f;border-radius:18px;border:1px dashed #334155;}
@media(max-width:768px){body{padding:16px;padding-bottom:30px;}.header{display:none;}.logo-area{position:static;text-align:center;margin-bottom:20px;}.logo-img{width:100px;height:100px;border-radius:28px;}.top-row{flex-direction:column;gap:12px;margin-bottom:20px;}.upload-card{order:2;justify-content:center;padding:12px;}.player-card{order:1;flex-direction:column;text-align:center;padding:16px;}.track-info{text-align:center;}.track-title{font-size:1rem;white-space:normal;}.controls{justify-content:center;margin-top:5px;}.ctrl-btn{width:48px;height:48px;font-size:1rem;}.play-btn{width:56px;height:56px;font-size:1.2rem;}.music-grid{grid-template-columns:1fr;gap:8px;}.music-item{padding:14px 16px;}.mode-btn{padding:6px 20px;font-size:.8rem;}.upload-btn{flex:1;text-align:center;padding:12px;font-size:1rem;}.upload-note{display:none;}}
@media(min-width:769px) and (max-width:1024px){.music-grid{grid-template-columns:repeat(2,1fr);}}
</style>
</head>
<body>
<div class="logo-area" id="logoArea"><img id="logoImg" class="logo-img" src="https://picsum.photos/id/20/100/100" alt="logo"></div>

<div class="header">
  <h1>🎵 音乐库</h1>
  <div class="header-links">
    <a class="header-link red" href="https://audiotool.cn/" target="_blank" rel="noopener noreferrer">点击前往压缩音乐</a>
    <a class="header-link" href="https://bk.xusser.press/" target="_blank" rel="noopener noreferrer">点击前往我的博客</a>
  </div>
</div>

<div class="top-row">
  <div class="upload-card">
    <button class="upload-btn" id="uploadBtn">📤 上传音乐</button>
    <span class="upload-note">MP3 | 需密码 | 单文件 ≤ 24MB</span>
    <input type="file" id="fileInput" accept="audio/mpeg,.mp3" multiple>
  </div>

  <div class="player-card">
    <div class="track-info">
      <div class="track-title" id="nowTitle">未选择歌曲</div>
      <div class="track-artist" id="nowArtist">点击列表播放</div>
    </div>
    <div class="progress-area">
      <div class="progress-bg" id="progressBg"><div class="progress-fill" id="progressFill"></div></div>
      <div class="time-row"><span id="curTime">0:00</span><span id="totalTime">0:00</span></div>
    </div>
    <div class="controls">
      <button class="ctrl-btn" id="prevBtn" title="上一首">⏮</button>
      <button class="ctrl-btn play-btn" id="playPauseBtn" title="播放/暂停">▶</button>
      <button class="ctrl-btn" id="nextBtn" title="下一首">⏭</button>
    </div>
  </div>
</div>

<div class="mode-bar">
  <button class="mode-btn active" data-mode="all">🎶 全部循环</button>
  <button class="mode-btn" data-mode="single">🔂 单曲循环</button>
</div>

<div class="music-section">
  <h3>📻 我的音乐库</h3>
  <div class="music-grid" id="musicList"></div>
</div>

<div id="passwordModal" class="modal">
  <div class="modal-content">
    <h3>🔐 需要密码</h3>
    <p id="modalActionText">请输入操作密码</p>
    <input type="password" id="modalPassword" placeholder="密码" autocomplete="current-password">
    <div>
      <button id="modalConfirmBtn">确认</button>
      <button id="modalCancelBtn" class="cancel">取消</button>
    </div>
  </div>
</div>

<div id="toastMsg" class="toast"></div>

<script>
const MAX_AUDIO_BYTES = 24 * 1024 * 1024;
const $ = id => document.getElementById(id);

let playMode = 'all';
let songsList = [];
let currentIndex = 0;
let audio = new Audio();
let isPlaying = false;
let modalMode = '';
let pendingDeleteId = '';
let uploadPassword = '';
let logoConfig = { imgUrl: '', linkUrl: '' };

function showToast(msg) {
  const toast = $('toastMsg');
  toast.innerText = msg;
  toast.style.display = 'block';
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.style.display = 'none', 2200);
}

function formatTime(sec) {
  if (!Number.isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return m + ':' + (s < 10 ? '0' + s : s);
}

function updatePlayButton() {
  $('playPauseBtn').innerText = isPlaying ? '⏸' : '▶';
}

function resetPlayerIfCurrentDeleted(deletedId) {
  const current = songsList[currentIndex];
  if (current && current.id === deletedId) {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    isPlaying = false;
    currentIndex = 0;
    $('nowTitle').innerText = '未选择歌曲';
    $('nowArtist').innerText = '点击列表播放';
    $('progressFill').style.width = '0%';
    $('curTime').innerText = '0:00';
    $('totalTime').innerText = '0:00';
    updatePlayButton();
  }
}

function playSongByIndex(index) {
  if (!songsList.length) return;
  currentIndex = (index + songsList.length) % songsList.length;
  const song = songsList[currentIndex];
  audio.src = song.url;
  audio.load();
  $('nowTitle').innerText = song.name;
  $('nowArtist').innerText = song.artist || '云端音乐';
  audio.play().then(() => { isPlaying = true; updatePlayButton(); }).catch(() => { isPlaying = false; updatePlayButton(); showToast('浏览器阻止自动播放，请再次点击播放'); });
}

function nextTrack() {
  if (!songsList.length) return;
  if (playMode === 'single') {
    if (audio.src) audio.currentTime = 0;
    audio.play().then(() => { isPlaying = true; updatePlayButton(); }).catch(() => {});
    return;
  }
  playSongByIndex(currentIndex + 1);
}

function prevTrack() {
  if (!songsList.length) return;
  playSongByIndex(currentIndex - 1);
}

function togglePlay() {
  if (!audio.src && songsList.length) { playSongByIndex(currentIndex || 0); return; }
  if (!audio.src) { showToast('暂无歌曲'); return; }
  if (isPlaying) {
    audio.pause();
    isPlaying = false;
    updatePlayButton();
  } else {
    audio.play().then(() => { isPlaying = true; updatePlayButton(); }).catch(() => { isPlaying = false; updatePlayButton(); showToast('播放失败'); });
  }
}

async function fetchSongs() {
  const res = await fetch('/api/songs');
  const data = await res.json();
  if (!data.success) throw new Error(data.error || '歌曲列表读取失败');
  return data.songs || [];
}

async function uploadSong(file, password) {
  const fd = new FormData();
  fd.append('song', file);
  fd.append('password', password);
  const res = await fetch('/api/upload', { method: 'POST', body: fd });
  return res.json();
}

async function deleteSongReq(id, password) {
  const res = await fetch('/api/delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, password })
  });
  return res.json();
}

function createIconButton(className, text, title) {
  const btn = document.createElement('button');
  btn.className = className;
  btn.type = 'button';
  btn.textContent = text;
  btn.title = title;
  return btn;
}

function renderMusicList() {
  const container = $('musicList');
  container.innerHTML = '';
  if (!songsList.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = '🎧 暂无音乐，点击上传';
    container.appendChild(empty);
    return;
  }

  songsList.forEach((song, index) => {
    const item = document.createElement('div');
    item.className = 'music-item';

    const name = document.createElement('div');
    name.className = 'music-name';
    name.textContent = song.name || '未命名音乐';
    name.title = song.name || '未命名音乐';

    const actions = document.createElement('div');
    actions.className = 'music-actions';

    const playBtn = createIconButton('icon-btn play-song', '▶', '播放');
    playBtn.onclick = () => playSongByIndex(index);

    const downloadBtn = createIconButton('icon-btn download-btn', '⬇️', '下载');
    downloadBtn.onclick = () => downloadSong(song);

    const deleteBtn = createIconButton('icon-btn delete-btn', '🗑️', '删除');
    deleteBtn.onclick = () => openPasswordModal('delete', song.id);

    actions.append(playBtn, downloadBtn, deleteBtn);
    item.append(name, actions);
    container.appendChild(item);
  });
}

function downloadSong(song) {
  const a = document.createElement('a');
  a.href = song.url + '?download=1';
  a.download = (song.name || 'music') + '.mp3';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function refreshAll() {
  try {
    const raw = await fetchSongs();
    songsList = raw.map(s => ({ ...s, artist: s.artist || '音乐人' }));
    renderMusicList();
  } catch (e) {
    showToast(e.message || '刷新失败');
  }
}

async function loadLogo() {
  try {
    const res = await fetch('/api/logo/get');
    const data = await res.json();
    if (!data.success || !data.config) return;
    logoConfig = data.config;
    const logoImg = $('logoImg');
    logoImg.src = logoConfig.imgUrl || 'https://picsum.photos/id/20/100/100';
    const logoArea = $('logoArea');
    logoArea.style.cursor = logoConfig.linkUrl ? 'pointer' : 'default';
    logoArea.onclick = () => { if (logoConfig.linkUrl) window.open(logoConfig.linkUrl, '_blank', 'noopener,noreferrer'); };
  } catch (e) {}
}

async function doUpload(files) {
  if (!uploadPassword) { showToast('请先输入上传密码'); return; }
  for (const file of files) {
    const name = file.name || '';
    if (!name.toLowerCase().endsWith('.mp3')) { showToast('跳过非 MP3: ' + name); continue; }
    if (file.size > MAX_AUDIO_BYTES) { showToast('文件过大，已跳过: ' + name); continue; }
    showToast('上传中: ' + name);
    try {
      const resp = await uploadSong(file, uploadPassword);
      showToast(resp.success ? ('✅ ' + resp.name) : ('❌ 失败: ' + (resp.error || '未知错误')));
      if (!resp.success && resp.error === '密码错误') break;
    } catch (e) {
      showToast('❌ 上传失败: ' + name);
    }
  }
  uploadPassword = '';
  await refreshAll();
}

function openPasswordModal(mode, id) {
  modalMode = mode;
  pendingDeleteId = id || '';
  $('modalActionText').innerText = mode === 'delete' ? '请输入删除密码' : '请输入上传密码';
  $('modalPassword').value = '';
  $('passwordModal').style.display = 'flex';
  setTimeout(() => $('modalPassword').focus(), 0);
}

function closePasswordModal() {
  $('passwordModal').style.display = 'none';
  $('modalPassword').value = '';
  modalMode = '';
  pendingDeleteId = '';
}

async function confirmPasswordModal() {
  const password = $('modalPassword').value;
  if (!password) { showToast('请输入密码'); return; }

  if (modalMode === 'delete') {
    const deletedId = pendingDeleteId;
    try {
      const result = await deleteSongReq(deletedId, password);
      if (result.success) {
        showToast('删除成功');
        resetPlayerIfCurrentDeleted(deletedId);
        await refreshAll();
        closePasswordModal();
      } else {
        showToast('删除失败: ' + (result.error || '密码错误'));
      }
    } catch (e) {
      showToast('删除失败');
    }
    return;
  }

  uploadPassword = password;
  closePasswordModal();
  $('fileInput').click();
}

function bindEvents() {
  $('uploadBtn').onclick = () => openPasswordModal('upload');
  $('fileInput').onchange = async e => {
    const files = Array.from(e.target.files || []);
    if (files.length) await doUpload(files);
    e.target.value = '';
  };

  $('playPauseBtn').onclick = togglePlay;
  $('nextBtn').onclick = nextTrack;
  $('prevBtn').onclick = prevTrack;

  audio.ontimeupdate = () => {
    if (!audio.duration) return;
    $('progressFill').style.width = (audio.currentTime / audio.duration) * 100 + '%';
    $('curTime').innerText = formatTime(audio.currentTime);
    $('totalTime').innerText = formatTime(audio.duration);
  };
  audio.onpause = () => { isPlaying = false; updatePlayButton(); };
  audio.onplay = () => { isPlaying = true; updatePlayButton(); };
  audio.onended = nextTrack;
  audio.onerror = () => { isPlaying = false; updatePlayButton(); showToast('音频读取失败'); };

  $('progressBg').onclick = e => {
    if (!audio.duration) return;
    const rect = $('progressBg').getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * audio.duration;
  };

  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      playMode = btn.dataset.mode || 'all';
      showToast(playMode === 'all' ? '全部循环' : '单曲循环');
    };
  });

  $('modalConfirmBtn').onclick = confirmPasswordModal;
  $('modalCancelBtn').onclick = closePasswordModal;
  $('passwordModal').onclick = e => { if (e.target.id === 'passwordModal') closePasswordModal(); };
  document.addEventListener('keydown', e => {
    if ($('passwordModal').style.display === 'flex' && e.key === 'Enter') confirmPasswordModal();
    if ($('passwordModal').style.display === 'flex' && e.key === 'Escape') closePasswordModal();
  });
}

async function init() {
  await loadLogo();
  bindEvents();
  await refreshAll();
}
init();
</script>
</body>
</html>`;

function withCors(headers = {}) {
  return {
    ...headers,
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Range",
    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  };
}

function json(data, init = {}) {
  return Response.json(data, { ...init, headers: withCors(init.headers || {}) });
}

function html(content) {
  return new Response(content, {
    headers: withCors({
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store"
    })
  });
}

function text(content, status = 200) {
  return new Response(content, {
    status,
    headers: withCors({ "Content-Type": "text/plain; charset=utf-8" })
  });
}

function getKV(env) {
  if (!env || !env.music_kv) throw new Error("缺少 KV 绑定：music_kv");
  return env.music_kv;
}

async function getValidPassword(env) {
  const kv = getKV(env);
  const storedPwd = await kv.get("admin_password");
  return storedPwd || env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD;
}

async function verifyPassword(env, password) {
  if (typeof password !== "string" || !password) return false;
  return password === await getValidPassword(env);
}

async function requirePassword(env, password) {
  const ok = await verifyPassword(env, password);
  if (!ok) return json({ success: false, error: "密码错误" }, { status: 403 });
  return null;
}

function safeFileName(name) {
  const base = String(name || "music.mp3")
    .replace(/[\\/\0]/g, "_")
    .replace(/[^a-zA-Z0-9\u4e00-\u9fa5._ -]/g, "_")
    .replace(/\s+/g, "_")
    .slice(0, 120);
  return base.toLowerCase().endsWith(".mp3") ? base : `${base}.mp3`;
}

function titleFromFileName(name) {
  return String(name || "未命名音乐").replace(/\.mp3$/i, "").slice(0, 120);
}

function parseUploadTime(id, metadata) {
  if (metadata && Number.isFinite(Number(metadata.uploadTime))) return Number(metadata.uploadTime);
  const m = String(id).match(/^(\d{10,})_/);
  return m ? Number(m[1]) : 0;
}

function isReservedKey(key) {
  return key === "admin_password" || key === "logo_config" || key.startsWith(META_PREFIX);
}

function isSongKey(key) {
  return !isReservedKey(key) && key.toLowerCase().endsWith(".mp3");
}

function normalizeUrl(value, baseUrl) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw, baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.href;
  } catch {
    return "";
  }
}

function contentDisposition(filename) {
  const fallback = String(filename || "music.mp3").replace(/["\\\r\n]/g, "_");
  const encoded = encodeURIComponent(fallback).replace(/['()]/g, escape).replace(/\*/g, "%2A");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

async function listAllSongKeys(kv) {
  const keys = [];
  let cursor;
  do {
    const result = await kv.list({ cursor });
    keys.push(...result.keys.map(k => k.name).filter(isSongKey));
    cursor = result.cursor;
    if (result.list_complete) break;
  } while (cursor);
  return keys;
}

async function handleSongs(env) {
  const kv = getKV(env);
  const keys = await listAllSongKeys(kv);
  const songs = await Promise.all(keys.map(async id => {
    let metadata = await kv.get(META_PREFIX + id, "json");
    if (!metadata || typeof metadata !== "object") {
      metadata = { name: titleFromFileName(id.replace(/^\d+_/, "")), artist: "未知歌手" };
    }
    const uploadTime = parseUploadTime(id, metadata);
    return {
      id,
      name: String(metadata.name || titleFromFileName(id)).slice(0, 120),
      artist: String(metadata.artist || "未知歌手").slice(0, 80),
      uploadTime,
      url: "/api/play/" + encodeURIComponent(id)
    };
  }));
  songs.sort((a, b) => b.uploadTime - a.uploadTime || b.id.localeCompare(a.id));
  return json({ success: true, songs });
}

function parseRange(rangeHeader, size) {
  if (!rangeHeader) return null;
  const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return null;
  let start = match[1] === "" ? undefined : Number(match[1]);
  let end = match[2] === "" ? undefined : Number(match[2]);
  if (start === undefined && end === undefined) return null;
  if (start === undefined) {
    const suffixLength = Math.min(end, size);
    start = size - suffixLength;
    end = size - 1;
  } else {
    end = end === undefined ? size - 1 : Math.min(end, size - 1);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || start >= size) return null;
  return { start, end };
}

async function handlePlay(request, env, songId) {
  const kv = getKV(env);
  const audioData = await kv.get(songId, { type: "arrayBuffer" });
  if (!audioData) return text("音乐不存在", 404);

  const metadata = await kv.get(META_PREFIX + songId, "json");
  const fileName = `${metadata && metadata.name ? metadata.name : titleFromFileName(songId)}.mp3`;
  const size = audioData.byteLength;
  const range = parseRange(request.headers.get("Range"), size);
  const download = new URL(request.url).searchParams.get("download") === "1";

  const baseHeaders = withCors({
    "Content-Type": "audio/mpeg",
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=86400",
    "Content-Disposition": download ? contentDisposition(fileName) : "inline"
  });

  if (range) {
    const chunk = audioData.slice(range.start, range.end + 1);
    return new Response(chunk, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Length": String(chunk.byteLength),
        "Content-Range": `bytes ${range.start}-${range.end}/${size}`
      }
    });
  }

  return new Response(audioData, {
    headers: {
      ...baseHeaders,
      "Content-Length": String(size)
    }
  });
}

async function handleUpload(request, env) {
  const kv = getKV(env);
  const formData = await request.formData();
  const songFile = formData.get("song");
  const password = formData.get("password");

  const authError = await requirePassword(env, password);
  if (authError) return authError;

  if (!songFile || typeof songFile.name !== "string") {
    return json({ success: false, error: "未收到文件" }, { status: 400 });
  }
  if (!songFile.name.toLowerCase().endsWith(".mp3")) {
    return json({ success: false, error: "请上传 MP3 文件" }, { status: 400 });
  }
  if (songFile.size > MAX_AUDIO_BYTES) {
    return json({ success: false, error: "文件过大。KV 单文件建议不超过 24MB" }, { status: 413 });
  }

  const timestamp = Date.now();
  const cleanName = safeFileName(songFile.name);
  const songId = `${timestamp}_${cleanName}`;
  const songBuffer = await songFile.arrayBuffer();
  const songName = titleFromFileName(songFile.name);

  await kv.put(songId, songBuffer);
  await kv.put(META_PREFIX + songId, JSON.stringify({
    name: songName,
    artist: "上传者",
    uploadTime: timestamp,
    size: songFile.size
  }));

  return json({ success: true, name: songName, id: songId });
}

async function handleDelete(request, env) {
  const kv = getKV(env);
  const { id, password } = await request.json();
  const authError = await requirePassword(env, password);
  if (authError) return authError;

  if (typeof id !== "string" || !isSongKey(id)) {
    return json({ success: false, error: "非法歌曲 ID" }, { status: 400 });
  }

  await Promise.all([
    kv.delete(id),
    kv.delete(META_PREFIX + id)
  ]);
  return json({ success: true });
}

async function handleLogoGet(env) {
  const kv = getKV(env);
  const config = await kv.get("logo_config", "json") || { imgUrl: "", linkUrl: "" };
  return json({
    success: true,
    config: {
      imgUrl: typeof config.imgUrl === "string" ? config.imgUrl : "",
      linkUrl: typeof config.linkUrl === "string" ? config.linkUrl : ""
    }
  });
}

async function handleLogoSave(request, env) {
  const kv = getKV(env);
  const body = await request.json();
  const authError = await requirePassword(env, body.password);
  if (authError) return authError;

  const imgUrl = normalizeUrl(body.imgUrl, request.url);
  const linkUrl = normalizeUrl(body.linkUrl, request.url);
  if (body.imgUrl && !imgUrl) return json({ success: false, error: "Logo 图片地址必须是 http/https URL" }, { status: 400 });
  if (body.linkUrl && !linkUrl) return json({ success: false, error: "Logo 跳转链接必须是 http/https URL" }, { status: 400 });

  await kv.put("logo_config", JSON.stringify({ imgUrl, linkUrl }));
  return json({ success: true });
}

async function handleLogoReset(request, env) {
  const kv = getKV(env);
  const body = await request.json().catch(() => ({}));
  const authError = await requirePassword(env, body.password);
  if (authError) return authError;

  await kv.put("logo_config", JSON.stringify({ imgUrl: "", linkUrl: "" }));
  return json({ success: true });
}

async function handlePasswordChange(request, env) {
  const kv = getKV(env);
  const body = await request.json();
  const oldPassword = body.old;
  const newPassword = body.newPassword || body.new;

  if (typeof newPassword !== "string" || newPassword.length < 4) {
    return json({ success: false, error: "新密码至少 4 位" }, { status: 400 });
  }

  const authError = await requirePassword(env, oldPassword);
  if (authError) return json({ success: false, error: "当前密码错误" }, { status: 403 });

  await kv.put("admin_password", newPassword);
  return json({ success: true });
}

async function handleVerify(request, env) {
  const { password } = await request.json();
  const ok = await verifyPassword(env, password);
  return json(ok ? { success: true } : { success: false, error: "密码错误" }, { status: ok ? 200 : 403 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (request.method === "OPTIONS") return new Response(null, { headers: withCors() });

      if (path === "/favicon.ico" && request.method === "GET") {
        return new Response(FAVICON_SVG, {
          headers: withCors({ "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=86400" })
        });
      }

      if (path === "/" && request.method === "GET") return html(HTML_CONTENT);
      if (path === "/admin" && request.method === "GET") return html(ADMIN_PAGE);
      if (path === "/picture" && request.method === "GET") return html(PICTURE_PAGE);

      if (path === "/api/verify" && request.method === "POST") return handleVerify(request, env);
      if (path === "/api/admin/password" && request.method === "POST") return handlePasswordChange(request, env);
      if (path === "/api/logo/get" && request.method === "GET") return handleLogoGet(env);
      if (path === "/api/logo/save" && request.method === "POST") return handleLogoSave(request, env);
      if (path === "/api/logo/reset" && request.method === "POST") return handleLogoReset(request, env);
      if (path === "/api/songs" && request.method === "GET") return handleSongs(env);
      if (path === "/api/upload" && request.method === "POST") return handleUpload(request, env);
      if (path === "/api/delete" && request.method === "POST") return handleDelete(request, env);

      if (path.startsWith("/api/play/") && request.method === "GET") {
        const songId = decodeURIComponent(path.slice("/api/play/".length));
        if (!isSongKey(songId)) return text("非法歌曲 ID", 400);
        return handlePlay(request, env, songId);
      }

      return text("Not found", 404);
    } catch (error) {
      return json({ success: false, error: error && error.message ? error.message : "服务器错误" }, { status: 500 });
    }
  }
};
