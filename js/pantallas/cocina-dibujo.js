// Dibujo de la cocina de inicio (recuperado de la app Nevera).
// Solo contiene marcado: el comportamiento esta en inicio.js.

export const DECORADO = `
  <div class="wall"></div><div class="bokeh b1"></div><div class="bokeh b2"></div><div class="wood"></div><div class="sheen"></div>
  <svg class="plant monstera" viewBox="0 0 190 262" aria-hidden="true">
    <defs>
      <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#58b36f"/><stop offset="1" stop-color="#1d6b3c"/></linearGradient>
      <mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
        <path d="M50 97 C8 82 -2 40 19 17 C34 1 66 1 81 17 C102 40 92 82 50 97Z" fill="#fff"/>
        <g stroke="#000" stroke-width="7" stroke-linecap="round" fill="none">
          <path d="M-2 52 L33 57"/><path d="M1 33 L35 43"/><path d="M15 12 L39 29"/><path d="M4 70 L36 67"/>
          <path d="M102 52 L67 57"/><path d="M99 33 L65 43"/><path d="M85 12 L61 29"/><path d="M96 70 L64 67"/>
        </g>
        <g fill="#000"><ellipse cx="40" cy="50" rx="3.5" ry="5"/><ellipse cx="60" cy="50" rx="3.5" ry="5"/><ellipse cx="42" cy="72" rx="3" ry="4.5"/><ellipse cx="58" cy="72" rx="3" ry="4.5"/></g>
      </mask>
      <symbol id="leaf" viewBox="0 0 100 100">
        <g mask="url(#cut)"><path d="M50 97 C8 82 -2 40 19 17 C34 1 66 1 81 17 C102 40 92 82 50 97Z" fill="url(#lg)"/><path d="M50 95 L50 8" stroke="#16542f" stroke-width="2.4" fill="none"/></g>
      </symbol>
    </defs>
    <g stroke="#2a7a47" stroke-width="3.4" fill="none" stroke-linecap="round">
      <path d="M95 232 Q80 205 62 172"/><path d="M95 232 Q110 190 128 142"/><path d="M95 232 Q92 170 90 112"/><path d="M95 232 Q130 215 150 192"/><path d="M95 232 Q60 230 38 207"/>
    </g>
    <g transform="translate(62 172) rotate(-30) scale(.95)"><use href="#leaf" x="-50" y="-96" width="100" height="100"/></g>
    <g transform="translate(128 142) rotate(18) scale(1.1)"><use href="#leaf" x="-50" y="-96" width="100" height="100"/></g>
    <g transform="translate(90 112) rotate(-6) scale(1.02)"><use href="#leaf" x="-50" y="-96" width="100" height="100"/></g>
    <g transform="translate(150 192) rotate(42) scale(.8)"><use href="#leaf" x="-50" y="-96" width="100" height="100"/></g>
    <g transform="translate(38 207) rotate(-58) scale(.7)"><use href="#leaf" x="-50" y="-96" width="100" height="100"/></g>
    <ellipse cx="95" cy="258" rx="46" ry="5" fill="rgba(0,0,0,.35)"/>
    <path d="M62 228 h66 l-7 31 h-52 z" fill="#b95d33"/><rect x="56" y="220" width="78" height="13" rx="3" fill="#cf7646"/><rect x="56" y="220" width="78" height="4" rx="2" fill="rgba(255,255,255,.18)"/>
  </svg>
  <svg class="plant snake" viewBox="0 0 84 210" aria-hidden="true">
    <defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2e7d4f"/><stop offset=".5" stop-color="#56a874"/><stop offset="1" stop-color="#1f5f3a"/></linearGradient></defs>
    <g fill="url(#sg)" stroke="#e3d36a" stroke-width="1.3" stroke-opacity=".55">
      <path d="M42 176 C30 120 30 50 38 6 C46 50 54 120 42 176Z"/><path d="M40 176 C20 130 14 80 12 40 C26 80 40 130 44 176Z"/>
      <path d="M44 176 C64 130 70 90 72 52 C58 90 46 130 40 176Z"/><path d="M42 176 C26 150 10 120 4 96 C20 114 36 140 46 176Z"/><path d="M42 176 C58 150 74 124 80 102 C64 120 50 142 40 176Z"/>
    </g>
    <ellipse cx="42" cy="205" rx="30" ry="4" fill="rgba(0,0,0,.35)"/>
    <path d="M16 172 h52 l-5 32 h-42 z" fill="#efe9dc"/><rect x="12" y="166" width="60" height="11" rx="3" fill="#fbf7ee"/><path d="M16 190 h52" stroke="rgba(0,0,0,.08)" stroke-width="2"/>
  </svg>
  <div class="vignette"></div>`;

export const ESCENA = `
  <div class="hstats">
    <button class="hst" data-go="nevera"><b id="hTotal">0</b>productos</button>
    <button class="hst w" data-go="caducan"><b id="hSoon">0</b>caducan <span class="more">›</span></button>
    <button class="hst g" data-go="lista"><b id="hBuy">0</b>a comprar <span class="more">›</span></button>
    <button class="hst n" id="hNew" data-go="nevera" hidden><b id="hNewN">0</b>nuevos <span class="more">›</span></button>
  </div>

  <div class="hscene" id="hScene">
    <div class="rail">
      <div class="lamp" style="left:18%"><i></i><b></b><s></s></div><div class="lamp" style="left:50%"><i></i><b></b><s></s></div><div class="lamp" style="left:82%"><i></i><b></b><s></s></div>
    </div>
    
  <svg class="pothos" viewBox="0 0 80 170" aria-hidden="true">
    <defs><symbol id="hr" viewBox="-12 -8 24 26"><path d="M0 0 C-9 -8 -16 4 0 16 C16 4 9 -8 0 0Z" fill="#4fae6c"/><path d="M0 1 L0 13" stroke="#2d7c48" stroke-width="1"/></symbol></defs>
    <path d="M40 0 C44 24 22 40 34 66 C46 92 24 108 34 150" stroke="#2f7d4b" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M40 0 C30 20 54 44 46 70 C40 96 58 120 50 142" stroke="#2f7d4b" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>
    <use href="#hr" x="30" y="16" width="18" height="19" transform="rotate(20 39 25)"/><use href="#hr" x="14" y="44" width="20" height="21" transform="rotate(-24 24 54)"/>
    <use href="#hr" x="34" y="66" width="20" height="21" transform="rotate(22 44 76)"/><use href="#hr" x="14" y="92" width="22" height="23" transform="rotate(-18 25 103)"/>
    <use href="#hr" x="36" y="112" width="20" height="21" transform="rotate(26 46 122)"/><use href="#hr" x="22" y="136" width="22" height="23" transform="rotate(-12 33 147)"/>
    <use href="#hr" x="50" y="40" width="18" height="19" transform="rotate(30 59 49)"/><use href="#hr" x="52" y="90" width="18" height="19" transform="rotate(18 61 99)"/>
  </svg>
    <div class="hring" id="hRing">
      <div class="pod" data-k="0" style="--r:0deg;--c:#2dd4bf"><div class="glass"></div><span class="badge" id="hB0" hidden></span><div class="art"><div class="fr"><div class="d d1"></div><div class="d d2"></div><i class="h h1"></i><i class="h h2"></i><i class="led"></i><i class="ft l"></i><i class="ft r"></i></div></div><div class="plate"></div><div class="name">Nevera</div></div>
      <div class="pod" data-k="1" style="--r:52deg;--c:#fbbf24"><div class="glass"></div><span class="badge" id="hB1" hidden></span><div class="art"><div class="ar"><i class="cor"></i><i class="pl"></i><div class="dr l"></div><div class="dr r"></div><i class="kn l"></i><i class="kn r"></i></div></div><div class="plate"></div><div class="name">Despensa</div></div>
      <div class="pod" data-k="2" style="--r:104deg;--c:#818cf8"><div class="glass"></div><span class="badge" id="hB2" hidden></span><div class="art" style="transform:translateX(-50%) scale(1.18);transform-origin:50% 100%"><div class="ho"><div class="in"></div><i class="sh s1"></i><i class="sh s2"></i>
  <i class="bt" style="--bc:#38bdf8;left:16px;top:16px;width:18px;height:34px"></i><i class="bt" style="--bc:#4ade80;left:42px;top:20px;width:20px;height:30px"></i><i class="sp" style="left:74px;top:36px;width:26px;height:14px"></i>
  <i class="rl" style="left:16px;top:70px;width:30px;height:30px"></i><i class="rl" style="left:50px;top:70px;width:30px;height:30px"></i><i class="bt" style="--bc:#f472b6;left:86px;top:66px;width:16px;height:34px"></i>
  <i class="bt" style="--bc:#fb923c;left:18px;top:116px;width:22px;height:28px"></i><i class="bt" style="--bc:#a78bfa;left:48px;top:112px;width:18px;height:32px"></i><i class="sp" style="left:76px;top:128px;width:24px;height:14px"></i></div></div><div class="plate"></div><div class="name">Hogar</div></div>
      <div class="pod" data-k="3" style="--r:156deg;--c:#fb923c"><div class="glass"></div><span class="badge" id="hB3" hidden></span><div class="art"><div class="cook"><div class="pot"><i class="lid"></i><i class="knob"></i><i class="hl"></i><i class="hr"></i></div>
  <div class="stove"><div class="hob"><i></i><i></i></div><div class="kbs"><i></i><i></i><i></i><i></i></div><div class="oven"><i class="win"></i><i class="bar"></i></div><i class="ft l"></i><i class="ft r"></i></div></div></div><div class="plate"></div><div class="name">Receta</div></div>
    </div>
  </div>

  <div class="hdots" id="hDots"><i class="on"></i><i></i><i></i><i></i></div>
  <div class="hpanel">
    <h3><b id="hName">Nevera</b><span id="hSub"></span></h3>
    <div class="hnums" id="hNums"></div>
    <button class="hgo" id="hGo">Abrir Nevera →</button>
  </div>
  <div class="hshort">
    <button data-go="lista"><em id="hShopN" hidden></em><span>🛒</span>Lista<b id="hShopT">&nbsp;</b></button>
    <button data-go="gastos"><span>📊</span>Gastos<b id="hSpend">&nbsp;</b></button>
    <button class="sc" id="hScan"><span>📷</span>Escanear<b>&nbsp;</b></button>
  </div>`;
