function compact(text: string) {
  return text.normalize().toLowerCase().replace(/ctrl\s*\/\s*⌘|⌘|cmd/g, 'ctrl')
    .replace(/−/g, '-').replace(/\s/g, '').replace(/(.)\+(?=.)/g, '$1')
}

export function matchesShortcut(label: string, query: string) {
  const text = compact(label)
  const term = compact(query)
  if (term === '분할' || term === 'split') return /여기서자르기|cuthere/.test(text)
  return text.includes(term)
}
