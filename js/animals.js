// Every animal in the app lives here. Each is drawn by js/art.js; to use a real
// picture instead, add `assets/animals/<id>.png` and list the id in
// assets/animals/index.json (see the README).
// Colours are soft background tints from the app palette (see css/style.css).
// `group` only matters for 'dinosaur' and 'flying_reptile' (the pteranodon: it
// lived with the dinosaurs but was not one); the others are descriptive.
// `food` is what the animal mostly eats (a key of FOODS); `alsoEats` lists other
// foods it eats too. `refuses` is the funny "no, thank you" food in the feeding
// game: chosen per animal so a parent would agree (an animal that eats some meat,
// fish or bugs never refuses those; dinosaurs choose between leaves and meat).
// `feet` is the footprint shape (null: no footprints) and `size` (s, m, l)
// sets how big its prints are.
export const ANIMALS = [
  { id: 'lion', group: 'wild', name: 'lion', sound: 'Roar!', color: '#fff1c9', food: 'meat', refuses: 'carrots', feet: 'paw', size: 'm' },
  { id: 'elephant', group: 'wild', name: 'elephant', sound: 'Toot toot!', color: '#e2f3fc', food: 'leaves', alsoEats: ['grass', 'bananas', 'bamboo', 'carrots'], refuses: 'meat', feet: 'round', size: 'l' },
  { id: 'monkey', group: 'wild', name: 'monkey', sound: 'Ooh ooh ah ah!', color: '#fde5e1', food: 'bananas', alsoEats: ['leaves', 'bugs', 'flowers'], refuses: 'grass', feet: 'paw', size: 'm' },
  { id: 'giraffe', group: 'wild', name: 'giraffe', sound: 'Munch munch!', color: '#fff1c9', food: 'leaves', alsoEats: ['flowers'], refuses: 'meat', feet: 'hoof', size: 'l' },
  { id: 'tiger', group: 'wild', name: 'tiger', sound: 'Grrr!', color: '#fde5e1', food: 'meat', refuses: 'corn', feet: 'paw', size: 'm' },
  { id: 'bear', group: 'wild', name: 'bear', sound: 'Growl!', color: '#fde5e1', food: 'berries', alsoEats: ['fish', 'bugs', 'meat', 'grass', 'flowers', 'leaves'], refuses: 'bamboo', feet: 'paw', size: 'l' },
  { id: 'panda', group: 'wild', name: 'panda', sound: 'Nom nom!', color: '#e6f5da', food: 'bamboo', refuses: 'flowers', feet: 'paw', size: 'm' },
  { id: 'cow', group: 'farm', name: 'cow', sound: 'Moo!', color: '#e6f5da', food: 'grass', alsoEats: ['flowers'], refuses: 'meat', feet: 'hoof', size: 'l' },
  { id: 'koala', group: 'wild', name: 'koala', sound: 'Yawn!', color: '#ece7fb', food: 'leaves', refuses: 'meat', feet: 'paw', size: 's' },
  { id: 'sheep', group: 'farm', name: 'sheep', sound: 'Baa!', color: '#e2f3fc', food: 'grass', alsoEats: ['flowers'], refuses: 'meat', feet: 'hoof', size: 'm' },
  { id: 'horse', group: 'farm', name: 'horse', sound: 'Neigh!', color: '#fff1c9', food: 'grass', alsoEats: ['carrots', 'flowers'], refuses: 'meat', feet: 'hoof', size: 'l' },
  { id: 'chicken', group: 'farm', name: 'chicken', sound: 'Cluck cluck!', color: '#e2f3fc', food: 'corn', alsoEats: ['bugs', 'grass', 'berries', 'meat', 'fish'], refuses: 'bamboo', feet: 'bird', size: 's' },
  { id: 'duck', group: 'farm', name: 'duck', sound: 'Quack quack!', color: '#e2f3fc', food: 'corn', alsoEats: ['bugs', 'grass', 'fish'], refuses: 'bananas', feet: 'bird', size: 's' },
  { id: 'dog', group: 'pet', name: 'dog', sound: 'Woof woof!', color: '#fde5e1', food: 'meat', alsoEats: ['fish', 'carrots', 'corn', 'bananas', 'berries', 'grass'], refuses: 'leaves', feet: 'paw', size: 'm' },
  { id: 'cat', group: 'pet', name: 'cat', sound: 'Meow!', color: '#ece7fb', food: 'fish', alsoEats: ['meat', 'grass'], refuses: 'bananas', feet: 'paw', size: 's' },
  { id: 'rabbit', group: 'pet', name: 'rabbit', sound: 'Hop hop!', color: '#ece7fb', food: 'carrots', alsoEats: ['grass', 'leaves', 'flowers'], refuses: 'meat', feet: 'paw', size: 's' },
  { id: 'mouse', group: 'pet', name: 'mouse', sound: 'Squeak!', color: '#ece7fb', food: 'corn', alsoEats: ['bugs', 'berries'], refuses: 'bamboo', feet: 'paw', size: 's' },
  { id: 'frog', group: 'water', name: 'frog', sound: 'Ribbit!', color: '#e6f5da', food: 'bugs', refuses: 'corn', feet: 'paw', size: 's' },
  { id: 'owl', group: 'bird', name: 'owl', sound: 'Hoot hoot!', color: '#fff1c9', food: 'meat', alsoEats: ['bugs'], refuses: 'berries', feet: 'bird', size: 's' },
  { id: 'penguin', group: 'bird', name: 'penguin', sound: 'Waddle waddle!', color: '#e2f3fc', food: 'fish', refuses: 'bananas', feet: 'bird', size: 'm' },
  { id: 'fish', group: 'water', name: 'fish', sound: 'Blub blub!', color: '#e2f3fc', food: 'bugs', alsoEats: ['leaves', 'fish', 'meat', 'corn'], refuses: 'bananas', feet: null, size: 's' },
  { id: 'whale', group: 'water', name: 'whale', sound: 'Splash!', color: '#e2f3fc', food: 'fish', refuses: 'carrots', feet: null, size: 'l' },
  { id: 'crocodile', group: 'water', name: 'crocodile', sound: 'Snap snap!', color: '#e6f5da', food: 'meat', alsoEats: ['fish'], refuses: 'bananas', feet: 'paw', size: 'l' },
  { id: 'bee', group: 'bug', name: 'bee', sound: 'Buzz buzz!', color: '#fff1c9', food: 'flowers', refuses: 'meat', feet: null, size: 's' },
  // Dinosaurs, and the pteranodon. They live in Dino Valley in the album.
  { id: 'trex', group: 'dinosaur', name: 'T-rex', sound: 'Rawr!', color: '#fde5e1', food: 'meat', refuses: 'leaves', feet: 'dino', size: 'l' },
  { id: 'triceratops', group: 'dinosaur', name: 'triceratops', sound: 'Stomp stomp!', color: '#efe4fb', food: 'leaves', refuses: 'meat', feet: 'round', size: 'l' },
  { id: 'stegosaurus', group: 'dinosaur', name: 'stegosaurus', sound: 'Swish swish!', color: '#ece7fb', food: 'leaves', refuses: 'meat', feet: 'round', size: 'l' },
  { id: 'brachiosaurus', group: 'dinosaur', name: 'brachiosaurus', sound: 'Munch munch!', color: '#e2f3fc', food: 'leaves', refuses: 'meat', feet: 'round', size: 'l' },
  { id: 'velociraptor', group: 'dinosaur', name: 'velociraptor', sound: 'Zoom zoom!', color: '#e6f5da', food: 'meat', refuses: 'leaves', feet: 'dino', size: 'm' },
  { id: 'ankylosaurus', group: 'dinosaur', name: 'ankylosaurus', sound: 'Thump thump!', color: '#f3ead9', food: 'leaves', refuses: 'meat', feet: 'round', size: 'l' },
  { id: 'spinosaurus', group: 'dinosaur', name: 'spinosaurus', sound: 'Splish splash!', color: '#dff5ee', food: 'fish', alsoEats: ['meat'], refuses: 'leaves', feet: 'dino', size: 'l' },
  { id: 'pteranodon', group: 'flying_reptile', name: 'pteranodon', sound: 'Whoosh!', color: '#ffe9d6', food: 'fish', refuses: 'leaves', feet: 'bird', size: 'm' },
];

// Foods (drawn in js/art.js). `kind` is plant or animal; the feeding game offers a
// food of the other kind as the second choice. Dinosaurs only ever see leaves,
// meat and fish (never animals being hunted: food pictures only).
export const FOODS = {
  leaves: { kind: 'plant' },
  grass: { kind: 'plant' },
  bamboo: { kind: 'plant' },
  bananas: { kind: 'plant' },
  carrots: { kind: 'plant' },
  corn: { kind: 'plant' },
  berries: { kind: 'plant' },
  flowers: { kind: 'plant' },
  meat: { kind: 'animal' },
  fish: { kind: 'animal' },
  bugs: { kind: 'animal' },
};

export const ANIMAL_IDS = ANIMALS.map((a) => a.id);

/** Dinosaurs and the pteranodon: they share Dino Valley in the album and the fern in the footprints game. */
export const isPrehistoric = (a) => a.group === 'dinosaur' || a.group === 'flying_reptile';

const byId = new Map(ANIMALS.map((a) => [a.id, a]));
export function getAnimal(id) {
  return byId.get(id);
}
