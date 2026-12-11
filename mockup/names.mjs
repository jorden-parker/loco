export function slugFor(name, fallback) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || fallback;
}

export function pageOpenedBy(label, project, mockups) {
  const slug = slugFor(label, "");
  return mockups.find((mockup) => mockup.project === project && [`page-${slug}`, slug].includes(mockup.name));
}

const endingsOfANameThatDescribes = [/[a-z](App|Flow|Hub|Pro)$/, /[- ](app|flow|hub|pro)$/i, /[a-z]{3}(ify)$/];
const namesInTheExamples = ["kiln", "ledger"];

export function whatIsWrongWithTheName(name) {
  const ending = endingsOfANameThatDescribes.map((pattern) => pattern.exec(name)?.[1]).find(Boolean);
  if (ending) return `is a description with ${ending === "ify" ? "-ify" : ending} on the end, as most products of its kind have; give it one short word that hints at what it promises`;
  if (namesInTheExamples.includes(name.trim().toLowerCase())) return "is the name in an example of these instructions; unless the user chose it, give the product one short word of its own that hints at what it promises";
  return null;
}
