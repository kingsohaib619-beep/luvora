const $ = (id) => document.getElementById(id);
const fields = ["recipient","sender","title","message","photo"];
let selectedStyle = "love";
const defaults = {
  love: {title:"You make life lovely.", message:"A little reminder that you are appreciated more than words can say."},
  birthday: {title:"Make a wish!", message:"Today is all about celebrating you. I hope your day is as wonderful as you are."},
  friendship: {title:"My forever favorite.", message:"Life is better with you in it. Here is to all the memories we have made."},
  thanks: {title:"Thank you.", message:"A little note to let you know how much your kindness means to me."}
};
function safeText(value, fallback){ return (value || "").trim() || fallback; }
function updatePreview(){
  $("pvRecipient").textContent = safeText($("recipient").value,"Someone special");
  $("pvSender").textContent = safeText($("sender").value,"YOU").toUpperCase();
  $("pvTitle").textContent = safeText($("title").value,defaults[selectedStyle].title);
  $("pvMessage").textContent = safeText($("message").value,defaults[selectedStyle].message);
  const photo = $("photo").value.trim();
  $("pvPhoto").style.backgroundImage = photo ? `url("${photo.replace(/["\\]/g,"")}")` : "";
  $("pvPhoto").textContent = photo ? "" : "✿";
  $("livePreview").className = "gift-preview theme-" + selectedStyle;
}
fields.forEach(id => $(id).addEventListener("input", updatePreview));
document.querySelectorAll("[data-style]").forEach(btn => btn.addEventListener("click", () => {
  selectedStyle = btn.dataset.style;
  document.querySelectorAll(".style-chip").forEach(b => b.classList.toggle("active", b === btn));
  if (!$("title").value.trim()) $("title").placeholder = defaults[selectedStyle].title;
  if (!$("message").value.trim()) $("message").placeholder = defaults[selectedStyle].message;
  updatePreview();
}));
document.querySelectorAll("[data-template]").forEach(btn => btn.addEventListener("click", () => {
  const style = btn.dataset.template;
  selectedStyle = style;
  document.querySelectorAll(".style-chip").forEach(b => b.classList.toggle("active", b.dataset.style === style));
  $("title").value = defaults[style].title;
  $("message").value = defaults[style].message;
  updatePreview();
  location.hash = "create";
}));
function encodeGift(data){
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  let binary = ""; bytes.forEach(b => binary += String.fromCharCode(b));
  return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function decodeGift(value){
  try {
    const binary = atob(value.replace(/-/g,"+").replace(/_/g,"/"));
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch(e){ return null; }
}
$("giftForm").addEventListener("submit", e => {
  e.preventDefault();
  const gift = {
    style:selectedStyle,
    recipient:safeText($("recipient").value,"Someone special"),
    sender:safeText($("sender").value,"Someone who cares"),
    title:safeText($("title").value,defaults[selectedStyle].title),
    message:safeText($("message").value,defaults[selectedStyle].message),
    photo:$("photo").value.trim()
  };
  const url = new URL(location.href);
  url.hash = "gift=" + encodeGift(gift);
  $("shareUrl").value = url.toString();
  $("shareResult").hidden = false;
  $("shareResult").scrollIntoView({behavior:"smooth",block:"nearest"});
});
$("copyLink").addEventListener("click", async () => {
  const input = $("shareUrl");
  try { await navigator.clipboard.writeText(input.value); $("copyLink").textContent = "Copied!"; }
  catch(e){ input.select(); document.execCommand("copy"); $("copyLink").textContent = "Copied!"; }
  setTimeout(() => $("copyLink").textContent = "Copy", 1800);
});
$("openGift").addEventListener("click", () => window.open($("shareUrl").value,"_blank","noopener"));
function showGift(gift){
  document.body.innerHTML = `
    <main class="shared-page theme-${gift.style || "love"}">
      <a class="brand shared-brand" href="${location.pathname}">luv<span>ora</span><i>✦</i></a>
      <article class="shared-card">
        <div class="shared-kicker">A LITTLE SOMETHING FOR</div>
        <h1>${escapeHTML(gift.recipient || "Someone special")}</h1>
        <div class="shared-heart">♡</div>
        <h2>${escapeHTML(gift.title || "You make life lovely.")}</h2>
        ${gift.photo ? `<img class="shared-photo" src="${escapeAttr(gift.photo)}" alt="A memory" referrerpolicy="no-referrer">` : ""}
        <p>${escapeHTML(gift.message || "")}</p>
        <div class="shared-from">WITH LOVE, ${escapeHTML(gift.sender || "Someone who cares")}</div>
      </article>
      <p class="shared-footer">A little moment, made with Luvora ✦</p>
    </main>`;
}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function escapeAttr(s){return escapeHTML(s).replace(/javascript:/gi,"");}
const match = location.hash.match(/^#gift=(.+)$/);
if(match){ const gift = decodeGift(match[1]); if(gift) showGift(gift); }
$("year").textContent = new Date().getFullYear();
updatePreview();
