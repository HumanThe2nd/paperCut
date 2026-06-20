import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

async function main() {
const output = path.resolve(process.cwd(), "samples");
await mkdir(output, { recursive: true });

const intakeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1900">
  <rect width="1400" height="1900" fill="#faf9f4"/>
  <rect x="70" y="60" width="1260" height="1780" rx="8" fill="white" stroke="#b8c6cf" stroke-width="3"/>
  <text x="120" y="145" font-family="Arial" font-size="44" font-weight="700" fill="#164e63">SYNTHETIC NEW PATIENT INTAKE</text>
  <text x="120" y="195" font-family="Arial" font-size="24" fill="#64748b">Demonstration data only — not a real person</text>
  <g font-family="Arial" font-size="25" fill="#334155">
    <text x="120" y="290">Given name</text><line x1="330" y1="298" x2="760" y2="298" stroke="#94a3b8"/>
    <text x="120" y="390">Family name</text><line x1="330" y1="398" x2="760" y2="398" stroke="#94a3b8"/>
    <text x="120" y="490">Date of birth</text><line x1="330" y1="498" x2="760" y2="498" stroke="#94a3b8"/>
    <text x="120" y="590">Phone</text><line x1="330" y1="598" x2="760" y2="598" stroke="#94a3b8"/>
    <text x="120" y="720" font-weight="700">Medications</text>
    <text x="120" y="920" font-weight="700">Allergies</text>
    <text x="120" y="1120" font-weight="700">Other information</text>
  </g>
  <g font-family="Bradley Hand, Comic Sans MS, cursive" font-size="38" fill="#1e3a5f" transform="rotate(-1 600 600)">
    <text x="350" y="290">Jordan</text><text x="350" y="390">Example</text><text x="350" y="490">1991-08-17</text><text x="350" y="590">555-0142</text>
    <text x="150" y="790">Metformin 500mg twice daily</text><text x="150" y="990">Penicillin - rash (unclear severity)</text>
    <text x="150" y="1190">Emergency contact: Alex Example, sibling</text><text x="150" y="1260">Mobility support requested</text>
  </g>
  <text x="120" y="1760" font-family="Arial" font-size="20" fill="#b91c1c">SYNTHETIC FIXTURE — DO NOT USE AS A CLINICAL RECORD</text>
</svg>`;
await sharp(Buffer.from(intakeSvg)).png().toFile(path.join(output, "synthetic-handwritten-intake.png"));

const pdf = await PDFDocument.create();
const regular = await pdf.embedFont(StandardFonts.Helvetica);
const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
const pages = [
  ["TRANSFERT DE PATIENT — DOCUMENT SYNTHÉTIQUE", "Patiente: Amélie Tremblay", "Date de naissance: 1988-04-12", "De: Clinique Exemple", "Vers: Hôpital Démo", "Motif: Continuité des soins"],
  ["RENSEIGNEMENTS CLINIQUES", "Médicament: Metformin 500 mg, oral, deux fois par jour", "Allergie: pénicilline — urticaire", "Condition: Diabète type 2", "Champ inattendu: Besoin d'un interprète lors du congé"],
];
for (const lines of pages) {
  const page = pdf.addPage([612, 792]);
  page.drawText(lines[0], { x: 45, y: 735, size: 16, font: bold, color: rgb(0.05, 0.28, 0.38) });
  lines.slice(1).forEach((line, index) => page.drawText(line, { x: 45, y: 675 - index * 55, size: 12, font: regular, color: rgb(0.12, 0.16, 0.22) }));
  page.drawText("SYNTHÉTIQUE — AUCUNE DONNÉE RÉELLE", { x: 45, y: 45, size: 9, font: bold, color: rgb(0.7, 0.1, 0.1) });
}
await writeFile(path.join(output, "synthetic-french-transfer.pdf"), await pdf.save());
console.log(`Generated synthetic fixtures in ${output}`);
}

void main();
