function getRandomColor(seed?: string) {
  const hash = seed
    ? [...seed].reduce((total, character) => total + character.charCodeAt(0), 0)
    : Math.random() * 360;
  return `hsl(${hash % 360}, 85%, 75%)`;
}

export function notePresentation(id?: string) {
  return {
    backgroundColor: getRandomColor(id || "note"),
    mixBlendMode: "multiply" as const,
  };
}
