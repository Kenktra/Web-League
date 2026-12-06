# Builds Godot SpriteFrames from a pixelfx sprite sheet (PNG + Aseprite-style JSON) the way the skill says:
# nearest filtering, the JSON's fps, loop and pivot. Prints PASS/FAIL lines for the GameSkill test runner.
# usage: godot --headless --path godot -s check_sheet.gd -- <sheet.json>
extends SceneTree

func _check(ok: bool, name: String, detail := "") -> void:
	print(("PASS " if ok else "FAIL ") + name + (": " + detail if detail != "" else ""))

func _init() -> void:
	var args := OS.get_cmdline_user_args()
	var json_path: String = args[0]
	var data = JSON.parse_string(FileAccess.get_file_as_string(json_path))
	_check(data != null and data.has("frames") and data.has("meta"), "Godot parses the sheet JSON")
	var meta: Dictionary = data["meta"]["pixelfx"]
	var img := Image.load_from_file(json_path.get_base_dir().path_join(data["meta"]["image"]))
	_check(img != null and img.get_width() == int(data["meta"]["size"]["w"]), "Godot loads the sheet PNG at its size", "%dx%d" % [img.get_width(), img.get_height()])
	var tex := ImageTexture.create_from_image(img)
	var frames := SpriteFrames.new()
	var anim: String = String(meta["id"]).get_file()
	frames.add_animation(anim)
	frames.set_animation_speed(anim, float(meta["fps"]))
	frames.set_animation_loop(anim, bool(meta["loop"]))
	for f in data["frames"]:
		var at := AtlasTexture.new()
		at.atlas = tex
		at.region = Rect2(f["frame"]["x"], f["frame"]["y"], f["frame"]["w"], f["frame"]["h"])
		frames.add_frame(anim, at)
	_check(frames.get_frame_count(anim) == int(meta["frames"]), "SpriteFrames has every frame", str(frames.get_frame_count(anim)))
	_check(frames.get_animation_speed(anim) == float(meta["fps"]), "animation plays at the JSON fps", str(meta["fps"]))
	_check(frames.get_animation_loop(anim) == bool(meta["loop"]), "loop flag follows the JSON")
	var size: Vector2 = frames.get_frame_texture(anim, 0).get_size()
	_check(size == Vector2(meta["frameSize"][0], meta["frameSize"][1]), "frame size matches frameSize", str(size))
	# the pivot: offset the sprite so the effect's origin (e.g. the feet) sits on the node position
	var spr := AnimatedSprite2D.new()
	spr.sprite_frames = frames
	spr.centered = false
	spr.offset = -Vector2(meta["pivot"][0], meta["pivot"][1])
	spr.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	root.add_child(spr)
	spr.play(anim)
	_check(spr.is_playing() and spr.offset == Vector2(-meta["pivot"][0], -meta["pivot"][1]), "AnimatedSprite2D plays with the pivot offset")
	# every frame has visible pixels (no empty frames in a loop)
	var empty := 0
	for f in data["frames"]:
		var r := Rect2i(f["frame"]["x"], f["frame"]["y"], f["frame"]["w"], f["frame"]["h"])
		if img.get_region(r).is_invisible():
			empty += 1
	_check(empty == 0, "no empty frame in the loop", "%d empty" % empty)
	quit(0)
