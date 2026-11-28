// The Yale Shakespeare volumes used for notes: those fully proofread on Wikisource.
// `died` is the last editor's death, as Wikisource's rights tag gives it: where it is after
// 1955 the notes are still under copyright in countries of life plus seventy years.
export interface YaleVolume { slug: string, title: string, year: number, index: string, editor: string, died: number }
const v = (slug: string, title: string, year: number, editor: string, died: number): YaleVolume => ({ slug, title, year, editor, died, index: `${title} (${year}) Yale.djvu` })
export const yaleVolumes: YaleVolume[] = [
  v('macbeth', 'Macbeth', 1918, 'Charlton Miner Lewis', 1923), v('hamlet', 'Hamlet', 1917, 'Jack Randall Crawford', 1968), v('king-lear', 'King Lear', 1917, 'William Lyon Phelps', 1943), v('romeo-and-juliet', 'Romeo and Juliet', 1917, 'Willard Higley Durham', 1955),
  v('julius-caesar', 'Julius Caesar', 1919, 'Lawrence Mason', 1939), v('antony-and-cleopatra', 'Antony and Cleopatra', 1921, 'Henry Seidel Canby', 1961), v('coriolanus', 'Coriolanus', 1924, 'Tucker Brooke', 1946), v('titus-andronicus', 'Titus Andronicus', 1926, 'Alexander Maclaren Witherspoon', 1964),
  v('richard-ii', 'Richard II', 1921, 'Llewellyn Morgan Buell', 1975), v('henry-iv-part-1', 'Henry IV Part 1', 1917, 'Samuel B. Hemingway', 1958), v('henry-iv-part-2', 'Henry IV Part 2', 1921, 'Samuel B. Hemingway', 1958), v('henry-v', 'Henry V', 1918, 'Robert Dudley French', 1954),
  v('henry-vi-part-1', 'Henry VI Part 1', 1918, 'Tucker Brooke', 1946), v('henry-vi-part-2', 'Henry VI Part 2', 1923, 'Tucker Brooke', 1946), v('henry-vi-part-3', 'Henry VI Part 3', 1923, 'Tucker Brooke', 1946), v('richard-iii', 'Richard III', 1927, 'Jack Randall Crawford', 1968),
  v('as-you-like-it', 'As You Like It', 1919, 'Jack Randall Crawford', 1968), v('a-midsummer-nights-dream', 'Midsummer Night\'s Dream', 1918, 'Willard Higley Durham', 1955), v('twelfth-night', 'Twelfth Night', 1922, 'George Henry Nettleton', 1959), v('the-merchant-of-venice', 'Merchant of Venice', 1923, 'William Lyon Phelps', 1943),
  v('loves-labors-lost', 'Love\'s Labour\'s Lost', 1925, 'Wilbur L. Cross and Tucker Brooke', 1948), v('the-tempest', 'Tempest', 1918, 'Chauncey B. Tinker', 1963), v('sonnets', 'Shakespeare\'s Sonnets', 1923, 'Edward Bliss Reed', 1940),
]
