/* legacy pieces for Organiser (infra), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const orgLogoOk=()=>Organiser.logoOk();
function orgSetName(v){Organiser.setName(v)}
function orgClearLogo(){Organiser.clearLogo();render()}
function orgPickLogo(inp){Organiser.pickLogo(inp,render,m=>alert(m))}
function orgBody(){return`<div class="mut">Shown in the first cell at the top of the scoresheet: the logo if there is one, otherwise the name.</div><label for="org-n">Name</label><input id="org-n" autocomplete="off" value="${esc(Organiser.name())}" onchange="orgSetName(this.value);render()" maxlength="60"><label for="org-l">Logo</label>${orgLogoOk()?`<div class="sgbox" style="max-width:220px"><img src="${Organiser.logo()}" alt="Organiser logo" style="display:block;max-width:100%;max-height:70px;margin:0 auto"></div>`:''}<input id="org-l" type="file" accept="image/*" onchange="orgPickLogo(this)">${orgLogoOk()?'<div class="row" style="margin-top:8px"><button class="del" onclick="orgClearLogo()">Remove logo</button></div>':''}`}
