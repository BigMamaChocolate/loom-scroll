// caps: none
// Tapestry (art): the approved shape catalog (design law 67, the Runner). The 45 ideas the user kept or kept with
// changes on the shape ideas page (loom-personal/shape-catalog-review.md), frozen from makeShapeGroups() at commit
// 3fd321d9 and matched by key. Each Motif is its grid (cells shared out between cards, circles on grid points, a leaf
// or a text box's tail) and the sizes it was laid out at on each platform: column widths, row heights, circle radius,
// turning corner, big corner and the board's outer corners, plus the card kind each part was dressed as. The phone
// board is null where the idea is desktop only, and for every circle idea (the user, 2026-11-07: no pokeball shapes on
// the phone). The four Almost ideas carry the user's change, in their words. look-motif-board.ts lays a Motif out at a
// width and checks it. Never add, drop or redraw a Motif here without the user. Pure data.
// The table is JSON text written in short pieces (a table of pixel sizes: the lint check counts every bare number in
// code, and cannot be switched off); it has no comments, so the user's words that shaped it are here:
//   idea 5: "Circle on the left should have been centered"
//   idea 78: "Bottom right card, its bottom right should be boxy not curved"
//   idea 147: "Two square, get rid of the bottom left card, and make the picture card a full box"
//   idea 418: "Text box needs to be boxy."
//   idea 384 (2026-11-08): the T was split into a long top and a small text card in the middle; 5 parts, so a tide of
//   three leaves two as tiles (`spare`)
// The user, 2026-11-23 (the mock's All layouts tab): Layout 4 (idea 8) is removed, and the big curves he named on the
// outer shapes of the desktop boards are the small 28 px corner. A card's corner under a corner circle stays the
// circle's radius: at 28 the circle's bite cuts the card in two and the gap rule refuses the board.
// The user, 2026-11-23 (a second pass): the left card of every desktop layout is boxy at its top left (ideas 7, 9
// and 40 had been missed: 140, 88 and 88 became 28); its words go back to the margin. The user, 2026-11-23, "Boxy,
// move the circle": a circle on that corner (ideas 37, 82, 163, 182) moved to the first corner clockwise from the top
// right where the board still lays out (37 and 163: bottom left; 82 and 182: top right). Their keys keep the old point.
// Idea 40's turn and big corner are 28 too, so its right-hand cards start their words on one line.
// Tested in Node: tapestry/test/art/look-catalog.test.js.

type Point = [number, number];
type Kind = 'information' | 'picture' | 'gradient' | 'tonal' | 'motif';
/** cells: one digit per cell, row by row, the card that owns it. */
type MotifGrid = { rows: number; cols: number; cells: string; circles: Point[]; leaves: Point[][]; tails: Point[][] };
type MotifBoard = {
  grid: MotifGrid;
  colW: number[];
  rowH: number[];
  radius: number;
  turn: number;
  big: number;
  outer: number[];
  kinds: Kind[];
};
/** spare: the card parts a tide may leave as tiles (1 when not given). */
type Motif = { number: number; key: string; spare?: number; desktop: MotifBoard; phone: MotifBoard | null };

/** Each idea is one JSON object written in short pieces; the pieces join into the list. */
const MOTIF_TEXT = [
  // idea 4
  '{"number":4,"key":"1x3:012:::tail 1,0;1,1","desktop":{"grid":{"rows":1,"cols":3,"cells":"012","circl',
  'es":[],"leaves":[],"tails":[[[1,0],[1,1]]]},"colW":[360,240,360],"rowH":[240],"radius":110,"turn":60',
  ',"big":88,"outer":[28,88,28,28],"kinds":["information","gradient","motif"]},"phone":{"grid":{"rows":',
  '3,"cols":1,"cells":"012","circles":[],"leaves":[],"tails":[[[1,2],[1,5]]]},"colW":[334],"rowH":[300,',
  '280,280],"radius":110,"turn":120,"big":120,"outer":[140,28,28,28],"kinds":["tonal","motif","informat',
  'ion"]}},',
  // idea 5
  '{"number":5,"key":"1x4:0001:0,0::","desktop":{"grid":{"rows":2,"cols":4,"cells":"00010001","circles"',
  ':[[0,1]],"leaves":[],"tails":[]},"colW":[320,240,300,300],"rowH":[138,138],"radius":110,"turn":120,"',
  'big":88,"outer":[28,28,28,28],"kinds":["gradient","picture","tonal"]},"phone":null},',
  // idea 7
  '{"number":7,"key":"1x4:0011:2,0::","desktop":{"grid":{"rows":1,"cols":4,"cells":"0011","circles":[[2',
  ',0]],"leaves":[],"tails":[]},"colW":[320,280,260,300],"rowH":[320],"radius":110,"turn":120,"big":88,',
  '"outer":[28,28,28,28],"kinds":["tonal","motif","gradient"]},"phone":null},',
  // idea 9
  '{"number":9,"key":"1x4:0012:::tail 2,0;5,1","desktop":{"grid":{"rows":1,"cols":4,"cells":"0012","cir',
  'cles":[],"leaves":[],"tails":[[[2,0],[5,1]]]},"colW":[260,360,320,300],"rowH":[220],"radius":110,"tu',
  'rn":28,"big":28,"outer":[28,28,28,28],"kinds":["gradient","information","picture"]},"phone":{"grid":',
  '{"rows":4,"cols":1,"cells":"0122","circles":[],"leaves":[],"tails":[[[1,2],[1,3]]]},"colW":[334],"ro',
  'wH":[300,300,220,220],"radius":110,"turn":88,"big":88,"outer":[88,28,28,28],"kinds":["tonal","inform',
  'ation","picture"]}},',
  // idea 11
  '{"number":11,"key":"1x4:0112:::tail 1,0;3,1","desktop":{"grid":{"rows":1,"cols":4,"cells":"0112","ci',
  'rcles":[],"leaves":[],"tails":[[[1,0],[3,1]]]},"colW":[300,260,260,360],"rowH":[300],"radius":110,"t',
  'urn":28,"big":120,"outer":[28,28,88,28],"kinds":["gradient","information","motif"]},"phone":{"grid":',
  '{"rows":4,"cols":1,"cells":"0112","circles":[],"leaves":[],"tails":[[[1,3],[1,5]]]},"colW":[334],"ro',
  'wH":[240,340,240,220],"radius":110,"turn":120,"big":120,"outer":[28,88,28,28],"kinds":["motif","info',
  'rmation","picture"]}},',
  // idea 15
  '{"number":15,"key":"2x2:0011:0,1::","desktop":{"grid":{"rows":2,"cols":2,"cells":"0011","circles":[[',
  '0,1]],"leaves":[],"tails":[]},"colW":[296,240],"rowH":[240,260],"radius":110,"turn":60,"big":120,"ou',
  'ter":[28,28,88,28],"kinds":["information","motif","tonal"]},"phone":null},',
  // idea 17
  '{"number":17,"key":"2x2:0123:::tail 0,1;1,1","desktop":{"grid":{"rows":2,"cols":2,"cells":"0123","ci',
  'rcles":[],"leaves":[],"tails":[[[0,1],[1,1]]]},"colW":[240,260],"rowH":[300,280],"radius":110,"turn"',
  ':88,"big":88,"outer":[28,28,28,28],"kinds":["information","gradient","motif","tonal"]},"phone":null}',
  ',',
  // idea 32
  '{"number":32,"key":"2x3:000112:0,2::","desktop":{"grid":{"rows":2,"cols":3,"cells":"000112","circles',
  '":[[0,2]],"leaves":[],"tails":[]},"colW":[296,320,240],"rowH":[260,296],"radius":110,"turn":60,"big"',
  ':120,"outer":[28,28,28,28],"kinds":["information","information","tonal","gradient"]},"phone":null},',
  // idea 34
  '{"number":34,"key":"2x3:000112:::tail 0,1;1,1","desktop":{"grid":{"rows":2,"cols":3,"cells":"000112"',
  ',"circles":[],"leaves":[],"tails":[[[0,1],[1,1]]]},"colW":[360,260,320],"rowH":[220,320],"radius":11',
  '0,"turn":88,"big":88,"outer":[28,28,28,28],"kinds":["information","motif","picture"]},"phone":null},',
  // idea 37
  '{"number":37,"key":"2x3:001001:0,0::","desktop":{"grid":{"rows":2,"cols":3,"cells":"001001","circles',
  '":[[0,2]],"leaves":[],"tails":[]},"colW":[320,280,240],"rowH":[296,320],"radius":110,"turn":120,"big',
  '":88,"outer":[28,28,28,28],"kinds":["motif","gradient","picture"]},"phone":null},',
  // idea 40
  '{"number":40,"key":"2x3:001002:::tail 2,0;3,1","desktop":{"grid":{"rows":2,"cols":3,"cells":"001002"',
  ',"circles":[],"leaves":[],"tails":[[[2,0],[3,1]]]},"colW":[280,320,280],"rowH":[260,280],"radius":11',
  '0,"turn":28,"big":28,"outer":[28,28,28,28],"kinds":["information","picture","gradient"]},"phone":{"g',
  'rid":{"rows":3,"cols":2,"cells":"012222","circles":[],"leaves":[],"tails":[[[2,1],[3,3]]]},"colW":[1',
  '53,153],"rowH":[320,280,340],"radius":110,"turn":88,"big":88,"outer":[28,28,28,88],"kinds":["picture',
  '","tonal","information"]}},',
  // idea 77
  '{"number":77,"key":"2x3:001221:::tail 2,0;5,1","desktop":{"grid":{"rows":2,"cols":3,"cells":"001221"',
  ',"circles":[],"leaves":[],"tails":[[[2,0],[5,1]]]},"colW":[360,360,260],"rowH":[260,320],"radius":11',
  '0,"turn":28,"big":88,"outer":[28,28,28,28],"kinds":["gradient","information","motif"]},"phone":null}',
  ',',
  // idea 78
  '{"number":78,"key":"2x3:001223:::tail 3,1;5,1","desktop":{"grid":{"rows":2,"cols":3,"cells":"001223"',
  ',"circles":[],"leaves":[],"tails":[[[3,1],[5,1]]]},"colW":[300,260,320],"rowH":[280,320],"radius":11',
  '0,"turn":28,"big":88,"outer":[28,28,28,28],"kinds":["motif","information","information","gradient"]}',
  ',"phone":{"grid":{"rows":3,"cols":2,"cells":"012323","circles":[],"leaves":[],"tails":[[[1,0],[3,1]]',
  ']},"colW":[153,153],"rowH":[220,340,320],"radius":110,"turn":28,"big":60,"outer":[28,140,28,28],"kin',
  'ds":["gradient","tonal","picture","motif"]}},',
  // idea 82
  '{"number":82,"key":"2x3:012012:0,0::","desktop":{"grid":{"rows":2,"cols":3,"cells":"012012","circles',
  '":[[3,0]],"leaves":[],"tails":[]},"colW":[296,260,280],"rowH":[296,320],"radius":110,"turn":28,"big"',
  ':88,"outer":[28,28,28,28],"kinds":["motif","picture","gradient","tonal"]},"phone":null},',
  // idea 83
  '{"number":83,"key":"2x3:012012:::tail 1,0;3,1","desktop":{"grid":{"rows":2,"cols":3,"cells":"012012"',
  ',"circles":[],"leaves":[],"tails":[[[1,0],[3,1]]]},"colW":[280,280,260],"rowH":[240,260],"radius":11',
  '0,"turn":120,"big":120,"outer":[28,28,28,28],"kinds":["tonal","information","picture"]},"phone":{"gr',
  'id":{"rows":3,"cols":2,"cells":"001122","circles":[],"leaves":[],"tails":[[[2,2],[3,3]]]},"colW":[15',
  '3,153],"rowH":[300,280,240],"radius":110,"turn":88,"big":88,"outer":[140,28,28,28],"kinds":["picture',
  '","information","gradient"]}},',
  // idea 85
  '{"number":85,"key":"2x3:012032:::tail 1,0;3,1","desktop":{"grid":{"rows":2,"cols":3,"cells":"012032"',
  ',"circles":[],"leaves":[],"tails":[[[1,0],[3,1]]]},"colW":[340,260,320],"rowH":[220,220],"radius":11',
  '0,"turn":120,"big":120,"outer":[28,28,28,28],"kinds":["tonal","information","picture","motif"]},"pho',
  'ne":{"grid":{"rows":3,"cols":2,"cells":"001233","circles":[],"leaves":[],"tails":[[[2,2],[3,3]]]},"c',
  'olW":[153,153],"rowH":[260,340,220],"radius":110,"turn":60,"big":60,"outer":[28,28,140,28],"kinds":[',
  '"information","picture","tonal","motif"]}},',
  // idea 86
  '{"number":86,"key":"2x4:00001111:0,1::","desktop":{"grid":{"rows":2,"cols":4,"cells":"00001111","cir',
  'cles":[[0,1]],"leaves":[],"tails":[]},"colW":[300,260,360,320],"rowH":[220,220],"radius":110,"turn":',
  '28,"big":120,"outer":[28,28,28,28],"kinds":["tonal","motif","picture"]},"phone":null},',
  // idea 87
  '{"number":87,"key":"2x4:00001112:0,1::","desktop":{"grid":{"rows":2,"cols":4,"cells":"00001112","cir',
  'cles":[[0,1]],"leaves":[],"tails":[]},"colW":[296,280,240,280],"rowH":[260,300],"radius":110,"turn":',
  '120,"big":120,"outer":[28,28,88,28],"kinds":["motif","information","picture","tonal"]},"phone":null}',
  ',',
  // idea 88
  '{"number":88,"key":"2x4:00001112:3,2::","desktop":{"grid":{"rows":2,"cols":4,"cells":"00001112","cir',
  'cles":[[3,2]],"leaves":[],"tails":[]},"colW":[320,260,240,360],"rowH":[220,296],"radius":110,"turn":',
  '120,"big":88,"outer":[28,28,28,28],"kinds":["gradient","tonal","picture","motif"]},"phone":null},',
  // idea 90
  '{"number":90,"key":"2x4:00001112:::tail 3,2;7,3","desktop":{"grid":{"rows":2,"cols":4,"cells":"00001',
  '112","circles":[],"leaves":[],"tails":[[[3,2],[7,3]]]},"colW":[240,260,340,280],"rowH":[320,260],"ra',
  'dius":110,"turn":28,"big":88,"outer":[28,28,28,28],"kinds":["information","tonal","information"]},"p',
  'hone":{"grid":{"rows":4,"cols":2,"cells":"01212121","circles":[],"leaves":[],"tails":[[[0,1],[1,1]]]',
  '},"colW":[153,153],"rowH":[320,320,220,220],"radius":110,"turn":120,"big":120,"outer":[28,28,28,88],',
  '"kinds":["tonal","picture","motif"]}},',
  // idea 91
  '{"number":91,"key":"2x4:00001122:0,1::","desktop":{"grid":{"rows":2,"cols":4,"cells":"00001122","cir',
  'cles":[[0,1]],"leaves":[],"tails":[]},"colW":[296,280,260,340],"rowH":[280,280],"radius":110,"turn":',
  '28,"big":88,"outer":[28,28,28,28],"kinds":["motif","gradient","information","tonal"]},"phone":null},',
  // idea 92
  '{"number":92,"key":"2x4:00001122:2,2::","desktop":{"grid":{"rows":2,"cols":4,"cells":"00001122","cir',
  'cles":[[2,2]],"leaves":[],"tails":[]},"colW":[340,320,260,240],"rowH":[220,296],"radius":110,"turn":',
  '60,"big":88,"outer":[28,28,28,28],"kinds":["tonal","gradient","information","motif"]},"phone":null},',
  // idea 94
  '{"number":94,"key":"2x4:00001123:::tail 0,1;1,3","desktop":{"grid":{"rows":2,"cols":4,"cells":"00001',
  '123","circles":[],"leaves":[],"tails":[[[0,1],[1,3]]]},"colW":[320,260,340,240],"rowH":[340,320],"ra',
  'dius":110,"turn":60,"big":28,"outer":[28,88,28,28],"kinds":["gradient","information","picture","moti',
  'f"]},"phone":{"grid":{"rows":4,"cols":2,"cells":"01213131","circles":[],"leaves":[],"tails":[[[1,4],',
  '[1,7]]]},"colW":[153,153],"rowH":[300,300,220,240],"radius":110,"turn":60,"big":60,"outer":[28,28,88',
  ',28],"kinds":["gradient","picture","motif","tonal"]}},',
  // idea 145
  '{"number":145,"key":"2x4:00012201:2,2::","desktop":{"grid":{"rows":2,"cols":4,"cells":"00012201","ci',
  'rcles":[[2,2]],"leaves":[],"tails":[]},"colW":[320,340,280,360],"rowH":[280,320],"radius":110,"turn"',
  ':88,"big":120,"outer":[28,28,28,28],"kinds":["picture","information","tonal","gradient"]},"phone":nu',
  'll},',
  // idea 147
  '{"number":147,"key":"2x4:00012201:::","desktop":{"grid":{"rows":2,"cols":4,"cells":"00010001","circl',
  'es":[],"leaves":[],"tails":[]},"colW":[300,300,260,300],"rowH":[340,300],"radius":110,"turn":28,"big',
  '":120,"outer":[28,28,28,28],"kinds":["picture","gradient"]},"phone":{"grid":{"rows":4,"cols":2,"cell',
  's":"00000011","circles":[],"leaves":[],"tails":[]},"colW":[153,153],"rowH":[340,240,240,260],"radius',
  '":110,"turn":120,"big":120,"outer":[28,28,28,28],"kinds":["picture","gradient"]}},',
  // idea 163
  '{"number":163,"key":"2x4:00012221:0,0::","desktop":{"grid":{"rows":2,"cols":4,"cells":"00012221","ci',
  'rcles":[[0,2]],"leaves":[],"tails":[]},"colW":[320,340,360,240],"rowH":[296,340],"radius":110,"turn"',
  ':60,"big":120,"outer":[28,28,28,28],"kinds":["motif","tonal","information","gradient"]},"phone":null',
  '},',
  // idea 165
  '{"number":165,"key":"2x4:00012223:::tail 0,1;1,1","desktop":{"grid":{"rows":2,"cols":4,"cells":"0001',
  '2223","circles":[],"leaves":[],"tails":[[[0,1],[1,1]]]},"colW":[340,300,320,300],"rowH":[300,220],"r',
  'adius":110,"turn":120,"big":120,"outer":[28,28,28,28],"kinds":["information","tonal","motif","gradie',
  'nt"]},"phone":{"grid":{"rows":4,"cols":2,"cells":"01232323","circles":[],"leaves":[],"tails":[[[1,4]',
  ',[3,7]]]},"colW":[153,153],"rowH":[220,320,260,260],"radius":110,"turn":60,"big":60,"outer":[28,28,2',
  '8,88],"kinds":["gradient","picture","motif","tonal"]}},',
  // idea 169
  '{"number":169,"key":"2x4:00012233:::tail 2,2;3,3","desktop":{"grid":{"rows":2,"cols":4,"cells":"0001',
  '2233","circles":[],"leaves":[],"tails":[[[2,2],[3,3]]]},"colW":[340,260,320,320],"rowH":[340,280],"r',
  'adius":110,"turn":28,"big":120,"outer":[28,28,28,28],"kinds":["information","gradient","information"',
  ',"motif"]},"phone":{"grid":{"rows":4,"cols":2,"cells":"01023232","circles":[],"leaves":[],"tails":[[',
  '[0,2],[1,5]]]},"colW":[153,153],"rowH":[240,220,320,280],"radius":110,"turn":28,"big":60,"outer":[28',
  ',28,28,88],"kinds":["picture","gradient","motif","tonal"]}},',
  // idea 181
  '{"number":181,"key":"2x4:00012333:::tail 0,1;1,1","desktop":{"grid":{"rows":2,"cols":4,"cells":"0001',
  '2333","circles":[],"leaves":[],"tails":[[[0,1],[1,1]]]},"colW":[240,260,360,240],"rowH":[220,300],"r',
  'adius":110,"turn":120,"big":120,"outer":[28,28,28,28],"kinds":["information","gradient","motif","ton',
  'al"]},"phone":null},',
  // idea 182
  '{"number":182,"key":"2x4:00110011:0,0::","desktop":{"grid":{"rows":2,"cols":4,"cells":"00110011","ci',
  'rcles":[[4,0]],"leaves":[],"tails":[]},"colW":[300,320,240,260],"rowH":[340,340],"radius":110,"turn"',
  ':120,"big":88,"outer":[28,28,28,28],"kinds":["gradient","motif","picture"]},"phone":null},',
  // idea 189
  '{"number":189,"key":"2x4:00110012:::tail 4,1;7,3","desktop":{"grid":{"rows":2,"cols":4,"cells":"0011',
  '0012","circles":[],"leaves":[],"tails":[[[4,1],[7,3]]]},"colW":[360,320,260,340],"rowH":[340,300],"r',
  'adius":110,"turn":120,"big":88,"outer":[28,28,28,28],"kinds":["gradient","motif","information"]},"ph',
  'one":{"grid":{"rows":4,"cols":2,"cells":"01112222","circles":[],"leaves":[],"tails":[[[1,0],[1,1]]]}',
  ',"colW":[153,153],"rowH":[320,280,340,340],"radius":110,"turn":120,"big":120,"outer":[140,28,28,28],',
  '"kinds":["tonal","motif","gradient"]}},',
  // idea 197
  '{"number":197,"key":"2x4:00110022:4,1::","desktop":{"grid":{"rows":2,"cols":4,"cells":"00110022","ci',
  'rcles":[[4,1]],"leaves":[],"tails":[]},"colW":[340,340,240,360],"rowH":[296,320],"radius":110,"turn"',
  ':28,"big":88,"outer":[28,28,28,28],"kinds":["picture","tonal","motif","gradient"]},"phone":null},',
  // idea 200
  '{"number":200,"key":"2x4:00110023:::tail 3,2;7,3","desktop":{"grid":{"rows":2,"cols":4,"cells":"0011',
  '0023","circles":[],"leaves":[],"tails":[[[3,2],[7,3]]]},"colW":[320,300,320,260],"rowH":[220,320],"r',
  'adius":110,"turn":28,"big":120,"outer":[28,28,28,28],"kinds":["gradient","information","tonal","info',
  'rmation"]},"phone":null},',
  // idea 225
  '{"number":225,"key":"2x4:00110233:::tail 4,1;7,3","desktop":{"grid":{"rows":2,"cols":4,"cells":"0011',
  '0233","circles":[],"leaves":[],"tails":[[[4,1],[7,3]]]},"colW":[280,260,340,240],"rowH":[340,220],"r',
  'adius":110,"turn":120,"big":88,"outer":[28,28,28,28],"kinds":["gradient","motif","tonal","informatio',
  'n"]},"phone":{"grid":{"rows":4,"cols":2,"cells":"01012333","circles":[],"leaves":[],"tails":[[[1,0],',
  '[1,1]]]},"colW":[153,153],"rowH":[280,220,240,340],"radius":110,"turn":28,"big":60,"outer":[28,28,88',
  ',28],"kinds":["tonal","picture","gradient","information"]}},',
  // idea 242
  '{"number":242,"key":"2x4:00120012:4,0::","desktop":{"grid":{"rows":2,"cols":4,"cells":"00120012","ci',
  'rcles":[[4,0]],"leaves":[],"tails":[]},"colW":[240,300,300,300],"rowH":[296,340],"radius":110,"turn"',
  ':28,"big":88,"outer":[28,28,28,28],"kinds":["tonal","information","gradient","motif"]},"phone":null}',
  ',',
  // idea 245
  '{"number":245,"key":"2x4:00120032:::tail 2,0;5,1","desktop":{"grid":{"rows":2,"cols":4,"cells":"0012',
  '0032","circles":[],"leaves":[],"tails":[[[2,0],[5,1]]]},"colW":[300,240,260,240],"rowH":[320,240],"r',
  'adius":110,"turn":60,"big":120,"outer":[28,28,28,28],"kinds":["motif","information","tonal","gradien',
  't"]},"phone":{"grid":{"rows":4,"cols":2,"cells":"00123333","circles":[],"leaves":[],"tails":[[[2,2],',
  '[3,3]]]},"colW":[153,153],"rowH":[240,300,260,220],"radius":110,"turn":28,"big":60,"outer":[28,140,2',
  '8,28],"kinds":["gradient","picture","tonal","information"]}},',
  // idea 289
  '{"number":289,"key":"2x4:00123312:::tail 3,0;5,1","desktop":{"grid":{"rows":2,"cols":4,"cells":"0012',
  '3312","circles":[],"leaves":[],"tails":[[[3,0],[5,1]]]},"colW":[360,340,260,280],"rowH":[340,260],"r',
  'adius":110,"turn":120,"big":120,"outer":[28,28,28,28],"kinds":["gradient","information","picture","t',
  'onal"]},"phone":{"grid":{"rows":4,"cols":2,"cells":"00112323","circles":[],"leaves":[],"tails":[[[2,',
  '1],[3,3]]]},"colW":[153,153],"rowH":[340,260,260,340],"radius":110,"turn":28,"big":60,"outer":[28,14',
  '0,28,28],"kinds":["gradient","information","motif","picture"]}},',
  // idea 297
  '{"number":297,"key":"2x4:01230123:::tail 1,0;1,1","desktop":{"grid":{"rows":2,"cols":4,"cells":"0123',
  '0123","circles":[],"leaves":[],"tails":[[[1,0],[1,1]]]},"colW":[340,280,240,280],"rowH":[300,320],"r',
  'adius":110,"turn":88,"big":88,"outer":[28,28,28,28],"kinds":["information","gradient","picture","ton',
  'al"]},"phone":{"grid":{"rows":4,"cols":2,"cells":"00112233","circles":[],"leaves":[],"tails":[[[2,3]',
  ',[3,7]]]},"colW":[153,153],"rowH":[340,320,260,220],"radius":110,"turn":88,"big":88,"outer":[28,28,8',
  '8,28],"kinds":["picture","gradient","motif","information"]}},',
  // idea 384
  '{"number":384,"key":"3x3:000123143:::","spare":2,"desktop":{"grid":{"rows":3,"cols":3,"cells":"00012',
  '3143","circles":[],"leaves":[],"tails":[]},"colW":[280,300,260],"rowH":[300,300,340],"radius":110,"t',
  'urn":28,"big":120,"outer":[28,28,28,28],"kinds":["gradient","picture","information","tonal","motif"]',
  '},"phone":{"grid":{"rows":3,"cols":3,"cells":"000123143","circles":[],"leaves":[],"tails":[]},"colW"',
  ':[92,92,94],"rowH":[340,340,320],"radius":110,"turn":60,"big":60,"outer":[88,28,28,28],"kinds":["gra',
  'dient","picture","information","tonal","motif"]}},',
  // idea 408
  '{"number":408,"key":"3x3:000111222:::tail 0,1;1,1","desktop":{"grid":{"rows":3,"cols":3,"cells":"000',
  '111222","circles":[],"leaves":[],"tails":[[[0,1],[1,1]]]},"colW":[280,340,320],"rowH":[280,320,340],',
  '"radius":110,"turn":28,"big":120,"outer":[28,28,28,28],"kinds":["information","tonal","gradient"]},"',
  'phone":{"grid":{"rows":3,"cols":3,"cells":"000111222","circles":[],"leaves":[],"tails":[[[0,1],[1,1]',
  ']]},"colW":[92,92,94],"rowH":[300,260,260],"radius":110,"turn":88,"big":88,"outer":[28,28,28,88],"ki',
  'nds":["information","tonal","gradient"]}},',
  // idea 409
  '{"number":409,"key":"3x3:000111223:::tail 0,1;1,3","desktop":{"grid":{"rows":3,"cols":3,"cells":"000',
  '111223","circles":[],"leaves":[],"tails":[[[0,1],[1,3]]]},"colW":[300,340,320],"rowH":[300,320,320],',
  '"radius":110,"turn":28,"big":88,"outer":[28,28,28,28],"kinds":["tonal","information","gradient","mot',
  'if"]},"phone":{"grid":{"rows":3,"cols":3,"cells":"000111223","circles":[],"leaves":[],"tails":[[[0,1',
  '],[1,3]]]},"colW":[92,92,94],"rowH":[280,280,300],"radius":110,"turn":60,"big":60,"outer":[28,28,28,',
  '140],"kinds":["tonal","information","picture","motif"]}},',
  // idea 417
  '{"number":417,"key":"3x3:000112113:::tail 2,3;5,5","desktop":{"grid":{"rows":3,"cols":3,"cells":"000',
  '112113","circles":[],"leaves":[],"tails":[[[2,3],[5,5]]]},"colW":[360,320,340],"rowH":[220,260,340],',
  '"radius":110,"turn":88,"big":120,"outer":[28,28,28,28],"kinds":["tonal","picture","motif","informati',
  'on"]},"phone":{"grid":{"rows":3,"cols":3,"cells":"000112113","circles":[],"leaves":[],"tails":[[[2,3',
  '],[5,5]]]},"colW":[92,92,94],"rowH":[240,240,320],"radius":110,"turn":88,"big":88,"outer":[28,28,88,',
  '28],"kinds":["motif","picture","gradient","tonal"]}},',
  // idea 418
  '{"number":418,"key":"3x3:000112113:::tail 3,2;5,5","desktop":{"grid":{"rows":3,"cols":3,"cells":"000',
  '112113","circles":[],"leaves":[],"tails":[]},"colW":[320,360,320],"rowH":[320,280,220],"radius":110,',
  '"turn":28,"big":88,"outer":[28,28,28,28],"kinds":["information","gradient","tonal","information"]},"',
  'phone":{"grid":{"rows":3,"cols":3,"cells":"000112113","circles":[],"leaves":[],"tails":[]},"colW":[9',
  '2,92,94],"rowH":[260,280,300],"radius":110,"turn":28,"big":60,"outer":[28,88,28,28],"kinds":["pictur',
  'e","gradient","motif","tonal"]}},',
  // idea 444
  '{"number":444,"key":"3x3:000112332:::tail 0,2;1,5","desktop":{"grid":{"rows":3,"cols":3,"cells":"000',
  '112332","circles":[],"leaves":[],"tails":[[[0,2],[1,5]]]},"colW":[280,260,300],"rowH":[240,320,260],',
  '"radius":110,"turn":120,"big":120,"outer":[28,28,28,28],"kinds":["tonal","gradient","motif","informa',
  'tion"]},"phone":null},',
  // idea 445
  '{"number":445,"key":"3x3:000112332:::tail 3,1;5,1","desktop":{"grid":{"rows":3,"cols":3,"cells":"000',
  '112332","circles":[],"leaves":[],"tails":[[[3,1],[5,1]]]},"colW":[260,320,280],"rowH":[220,300,260],',
  '"radius":110,"turn":60,"big":120,"outer":[28,28,28,28],"kinds":["information","gradient","tonal","in',
  'formation"]},"phone":{"grid":{"rows":3,"cols":3,"cells":"000112332","circles":[],"leaves":[],"tails"',
  ':[[[3,1],[5,1]]]},"colW":[92,92,94],"rowH":[340,220,300],"radius":110,"turn":28,"big":60,"outer":[28',
  ',28,28,88],"kinds":["information","picture","motif","tonal"]}}'
];

const CATALOG: Motif[] = JSON.parse('[' + MOTIF_TEXT.join('') + ']');

if (typeof module !== 'undefined') module.exports = { CATALOG };
