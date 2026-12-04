"""Rebuild src/data/*.json from the original Flask project's seed files (read-only)."""
import ast, json, pathlib

root = pathlib.Path(__file__).resolve().parents[2]
out = root / 'web' / 'src' / 'data'
tree = lambda f: ast.parse((root / f).read_text())

videos = {}
for node in ast.walk(tree('app/utils.py')):
    if isinstance(node, ast.Dict):
        for k, v in zip(node.keys, node.values):
            if isinstance(k, ast.Constant) and isinstance(v, ast.Dict):
                d = {a.value: b.value for a, b in zip(v.keys, v.values) if isinstance(b, ast.Constant)}
                if 'embed' in d:
                    videos[k.value] = d['embed'].replace('/embed/', '/watch?v=')

exercises = {}
for f in ('init_workout_exercises.py', 'populate_exercises.py', 'init_data.py', 'app/__init__.py'):
    for node in ast.walk(tree(f)):
        if isinstance(node, ast.Call) and getattr(node.func, 'id', '') == 'Exercise':
            d = {k.arg: k.value.value for k in node.keywords if isinstance(k.value, ast.Constant)}
            if d.get('name') and d['name'].lower() not in exercises:
                exercises[d['name'].lower()] = {
                    'name': d['name'], 'category': d.get('category', 'Other'),
                    'muscle': d.get('muscle_group', ''), 'equipment': d.get('equipment', ''),
                    'how': d.get('instructions') or d.get('description', ''),
                }
# Tutorials are attached only where the exercise really is the movement in the video.
# Partial name matching would, for example, give "Upright Rows" a barbell row tutorial.
EXACT = {
    'barbell squat': 'squat', 'squats': 'squat', 'deadlift': 'deadlift',
    'barbell bench press': 'bench press', 'overhead press': 'overhead press',
    'dumbbell shoulder press': 'shoulder press', 'barbell rows': 'barbell row',
    'lat pulldown': 'lat pulldown', 'pull-ups': 'pull-up', 'push-ups': 'push-up',
    'lunges': 'lunge', 'walking lunges': 'lunge', 'plank': 'plank', 'planks': 'plank',
    'burpees': 'burpee', 'tricep dips': 'tricep dip', 'romanian deadlift': 'romanian deadlift',
    'leg press': 'leg press',
}
# Drop plural/singular and renamed duplicates between the old seed scripts.
for duplicate, kept in (('planks', 'plank'), ('squats', 'barbell squat')):
    if kept in exercises:
        exercises.pop(duplicate, None)
for key, e in exercises.items():
    if key in EXACT and EXACT[key] in videos:
        e['video'] = videos[EXACT[key]]

foods = []
for node in ast.walk(tree('populate_food_database.py')):
    if isinstance(node, ast.Assign) and getattr(node.targets[0], 'id', '') == 'COMPREHENSIVE_FOODS':
        seen = set()
        for category, items in ast.literal_eval(node.value).items():
            for name, calories, serving, _ in items:
                if name.lower() not in seen:
                    seen.add(name.lower())
                    foods.append({'name': name, 'calories': calories, 'serving': serving, 'category': category})

(out / 'exercises.json').write_text(json.dumps(sorted(exercises.values(), key=lambda e: e['name']), indent=0))
(out / 'foods.json').write_text(json.dumps(foods, indent=0))
print(len(exercises), 'exercises,', sum('video' in e for e in exercises.values()), 'with video,', len(foods), 'foods')
