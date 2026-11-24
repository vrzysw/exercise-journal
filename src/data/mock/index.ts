import { MUSCLES } from "./muscles";
import { EQUIPMENT } from "./equipment";
import { EXERCISES } from "./exercises";
import { FOODS } from "./foods";
import { MEAL_TEMPLATES } from "./meals";

export { MUSCLES, EQUIPMENT, EXERCISES, FOODS, MEAL_TEMPLATES };

export const MOCK_COUNTS = {
  muscles: MUSCLES.length,
  equipment: EQUIPMENT.length,
  exercises: EXERCISES.length,
  foods: FOODS.length,
  meals: MEAL_TEMPLATES.length,
} as const;
