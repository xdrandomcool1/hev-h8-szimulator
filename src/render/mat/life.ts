// Élő réteg anyagai: gyalogos és mozgó autó. A people.ts / cars.ts tölti be; a library.ts-be a koordinátor köti.
import { MeshStandardMaterial } from 'three';
import { registerMaterials } from '../materials.ts';

registerMaterials({
  life_person: () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 }),
  life_car: () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.22 }),
});
