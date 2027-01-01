(() => {
  "use strict";
  function tableSummary(raw) {
    const lines = raw.trim().split(/\r?\n/);
    if (lines.length < 2)
      return "Ajoute une ligne d’en-têtes puis des valeurs.";
    const sep = ["\t", ";", ","].sort(
      (a, b) => lines[0].split(b).length - lines[0].split(a).length,
    )[0];
    const labels = lines.shift().split(sep);
    const totals = labels.map(() => ({ count: 0, total: 0 }));
    for (const line of lines) {
      const cells = line.split(sep);
      if (cells.length !== labels.length || line.includes('"'))
        return "Tableau simple attendu, sans guillemets et de largeur constante.";
      cells.forEach((cell, i) => {
        const n = Number(cell.trim().replace(",", "."));
        if (cell.trim() && Number.isFinite(n)) {
          totals[i].count++;
          totals[i].total += n;
        }
      });
    }
    return (
      lines.length +
      " lignes\n" +
      totals
        .map(
          ({ count, total }, i) =>
            labels[i] +
            " · " +
            (count
              ? count +
                " nombres · somme " +
                total +
                " · moyenne " +
                Number((total / count).toPrecision(8))
              : "texte"),
        )
        .join("\n")
    );
  }
  function oneEditor() {
    popup(
      "lab",
      '<h2>ACE Intelligence</h2><p>Texte, code ou tableau simple. Les documents restent en mémoire jusqu’à la fermeture du panneau.</p><form id="one-doc"><select class="field" name="mode" aria-label="Outil"><option value="write">Rédiger un document</option><option value="slides">Préparer une présentation</option><option value="meeting">Compte rendu de réunion</option><option value="code">Assistant de programmation</option><option value="table">Analyser un tableau CSV / TSV</option><option value="translate">Traduire en français</option></select><textarea class="field" maxlength="16000" rows="7" name="text" required placeholder="Sujet, texte, transcription ou code" aria-label="Source"></textarea><label class="row"><input type="checkbox" name="consent">Tous les participants acceptent la transcription et le résumé.</label><div class="row"><button type="button" id="listen">Sous-titres locaux</button><button type="button" id="interpret">Interpréter en français</button><button class="primary">Analyser</button></div></form><p id="one-state" role="status"></p><textarea class="field" id="one-output" rows="6" maxlength="32000" aria-label="Document modifiable" placeholder="Résultat ou texte libre. Sépare les diapositives avec une ligne ---"></textarea><div class="row"><button id="to-board">Épingler</button><button id="present">Présenter</button><button id="doc-save">Exporter .md</button></div>' +
        btn(
          "lab-model",
          "Choisir le modèle adapté à ce PC",
          "pulse",
          oneModel(),
        ) +
        "<p>Modèle actuel · " +
        esc(s.aiModel) +
        " · Ollama requis pour la génération. La taille recommandée est une estimation.</p>",
    );
    const f = $("#one-doc"),
      out = $("#one-output"),
      status = $("#one-state");
    const content = () => out.value.trim() || f.elements.text.value.trim();
    f.onsubmit = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const mode = f.elements.mode.value;
      if (mode === "meeting" && !f.elements.consent.checked) {
        status.textContent = "Accord de tous les participants requis.";
        return;
      }
      if (mode === "table") {
        out.value = tableSummary(f.elements.text.value);
        return;
      }
      status.textContent = "Traitement local…";
      send("one-text", {
        mode,
        text: f.elements.text.value,
        model: s.aiModel,
        request: ++oneSerial,
      });
    };
    $("#listen").onclick = () => oneListen(f, false);
    $("#interpret").onclick = () => oneListen(f, true);
    f.elements.consent.onchange = () => {
      if (!f.elements.consent.checked) stopOneVoice();
    };
    $("#to-board").onclick = () => {
      if (content() && content().length <= 3000) {
        dismiss();
        boardAdd("note", content());
      } else status.textContent = "Entre 1 et 3 000 caractères par carte.";
    };
    $("#doc-save").onclick = () => {
      if (content()) send("one-export", { text: content() });
    };
    $("#present").onclick = () => {
      if (content()) {
        oneSlides = content().split(/^\s*---\s*$/m);
        oneSlide = 0;
        presentOne();
      }
    };
  }
  function presentOne() {
    popup(
      "lab",
      "<small>DIAPOSITIVE " +
        (oneSlide + 1) +
        " / " +
        oneSlides.length +
        '</small><article class="one-slide">' +
        esc(oneSlides[oneSlide]) +
        '</article><div class="row"><button id="prev">← Précédente</button><button id="next">Suivante →</button><button data-do="cancel">Fermer</button></div>',
    );
    $("#prev").onclick = () => {
      if (oneSlide) {
        oneSlide--;
        presentOne();
      }
    };
    $("#next").onclick = () => {
      if (oneSlide < oneSlides.length - 1) {
        oneSlide++;
        presentOne();
      }
    };
  }
  optionalReady("editor", { oneEditor });
})();
