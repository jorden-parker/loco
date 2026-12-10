export function slugFor(name, fallback) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || fallback;
}

export function pageOpenedBy(label, project, mockups) {
  const slug = slugFor(label, "");
  return mockups.find((mockup) => mockup.project === project && [`page-${slug}`, slug].includes(mockup.name));
}
