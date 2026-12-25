// Alles, was die Aktion „Health-Messungen suchen“ auf dem iPhone kennt. Die Namen müssen genau stimmen, auch bei deutschem iPhone.
// Quelle ist die Namenstabelle in iOS 26.1 (WFHealthKitReadableSampleTypeToSampleTypeIdentifierDictionary), 166 Einträge.
// Nicht dabei und mit Kurzbefehlen allein nicht lesbar: Trainings, EKG, Gemütszustand, Medikamente, Zeit bei Tageslicht.

/** Messwerte mit Zahl und Einheit. */
export const QUANTITIES = [
  "Steps", "Active Calories", "Exercise Time", "Move Time", "Stand Time", "Walking Steadiness", "Resting Calories",
  "Cycling Distance", "Snow Sports Distance", "Swimming Distance", "Walking + Running Distance",
  "Wheelchair Distance", "Flights Climbed", "Nike Fuel", "Wheelchair Push Count", "Running Ground Contact Time",
  "Running Power", "Running Speed", "Running Stride Length", "Running Vertical Oscillation", "Six-Minute Walk",
  "Stair Speed: Up", "Stair Speed: Down", "Swimming Stroke Count", "UV Index", "VO2 Max", "Walking Asymmetry",
  "Double Support Time", "Walking Speed", "Step Length", "Sleep Wrist Temperature", "Body Fat Percentage", "Weight",
  "Body Mass Index", "Height", "Lean Body Mass", "Waist Circumference", "Atrial Fibrillation Burden",
  "Basal Body Temperature", "Diastolic Blood Pressure", "Systolic Blood Pressure", "Body Temperature", "Heart Rate",
  "Heart Rate Recovery, 1 min", "Heart Rate Variability", "Respiratory Rate", "Resting Heart Rate",
  "Walking Heart Rate Average", "Blood Alcohol Content", "Blood Glucose", "Electrodermal Activity",
  "Environmental Audio Exposure", "Forced Expiratory Volume, 1 sec", "Forced Vital Capacity",
  "Headphone Audio Exposure", "Inhaler Usage", "Insulin Delivery", "Number of Alcoholic Beverages",
  "Number of Times Fallen", "Oxygen Saturation", "Peak Expiratory Flow Rate", "Peripheral Perfusion Index", "Biotin",
  "Caffeine", "Calcium", "Carbohydrates", "Chloride", "Dietary Cholesterol", "Chromium", "Copper", "Dietary Calories",
  "Monounsaturated Fat", "Polyunsaturated Fat", "Saturated Fat", "Total Fat", "Fiber", "Folate", "Iodine", "Iron",
  "Magnesium", "Manganese", "Molybdenum", "Niacin", "Pantothenic Acid", "Phosphorus", "Potassium", "Protein",
  "Riboflavin", "Selenium", "Sodium", "Sugar", "Thiamin", "Vitamin A", "Vitamin B12", "Vitamin B6", "Vitamin C",
  "Vitamin D", "Vitamin E", "Vitamin K", "Water", "Zinc", "Underwater Depth", "Water Temperature",
];

/** Ereignisse mit Beginn und Ende, ohne den Schlaf. */
export const CATEGORIES = [
  "Abdominal Cramps", "Acne", "Appetite Changes", "Stand Hour", "Walking Steadiness Event", "Bladder Incontinence",
  "Bloating", "Breast Pain", "Cervical Mucus Quality", "Chest Tightness or Pain", "Chills", "Constipation",
  "Contraceptive", "Coughing", "Diarrhea", "Dizziness", "Dry Skin", "Fainting", "Fatigue", "Fever",
  "Generalized Body Ache", "Hair Loss", "Handwashing", "Headache", "Heartburn", "High Heart Rate", "Hot Flashes",
  "Infrequent Menstrual Cycles", "Irregular Heart Rhythm", "Irregular Menstrual Cycles", "Lactation", "Loss of Smell",
  "Loss of Taste", "Low Cardio Fitness", "Lower Back Pain", "Low Heart Rate", "Memory Lapse", "Menstruation",
  "Mindful Session", "Mood Changes", "Nausea", "Night Sweats", "Ovulation Test Result", "Pelvic Pain",
  "Persistent Intermenstrual Bleeding", "Pregnancy", "Pregnancy Test Result", "Progesterone Test Result",
  "Prolonged Menstrual Periods", "Rapid Pounding or Fluttering Heartbeat", "Runny Nose", "Sexual Activity",
  "Shortness of Breath", "Sinus Congestion", "Skipped Heartbeat", "Sleep Changes", "Sore Throat", "Toothbrushing",
  "Vaginal Dryness", "Vomiting", "Wheezing", "Spotting",
];
