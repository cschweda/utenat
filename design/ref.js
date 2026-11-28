// Reference-only helpers for the mockups. Not app code.
// The sample is Macbeth 1.7.1–7, word for word as in Folger Digital Texts (CC BY-NC 3.0).
var LINES = [
  [["If","×"],["it","/"],["were","×"],["done","/"],["when","×"],["’tis","/"],["done,","×"],["then","/"],["’twere","×"],["well","/"]],
  [["It","×"],["were","/"],["done","×"],["quickly.","/×"],["If","/"],["th’",""],["assassination","×/×/×"]],
  [["Could","×"],["trammel","/×","hit"],["up","/","hit"],["the","×"],["consequence","/×/"],["and","×"],["catch","/"]],
  [["With","×"],["his","/"],["surcease","×/"],["success,","×/"],["that","×"],["but","/"],["this","×"],["blow","/"]],
  [["Might","×"],["be","/"],["the","×"],["be-all","/×"],["and","/"],["the","×"],["end-all","/×"],["here,","/"]],
  [["But","×"],["here,","/"],["upon","×/"],["this","×"],["bank","/"],["and","×"],["shoal","/"],["of","×"],["time,","/"]],
  [["We’d","×"],["jump","/"],["the","×"],["life","/"],["to","×"],["come.","/"],["But","×"],["in","/"],["these","×"],["cases","/×"]]
];
var HEAT = [1, 2, 5, 4, 0, 3, 1];   // step per line: 0 = never prompted (no bar), 1 to 5 = --heat-1 to --heat-5
function renderLines(el, withStress) {
  el.innerHTML = LINES.map(function (ln, i) {
    var words = ln.map(function (w) {
      var t = w[2] ? "<mark>" + w[0] + "</mark>" : w[0];
      return withStress ? '<span class="w"><span class="st" aria-hidden="true">' + (w[1] || "&nbsp;") + "</span>" + t + "</span>" : t;
    }).join(withStress ? "" : " ");
    return '<div class="line"><div class="lineno">' + (i + 1) + '</div><div class="heat' + (HEAT[i] ? '" style="opacity:var(--heat-' + HEAT[i] + ')' : ' none') + '"></div><div class="verse">' + words + "</div></div>";
  }).join("");
}
function setTheme(t) { document.documentElement.setAttribute("data-theme", t); }
