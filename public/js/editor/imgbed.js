/**
 * imgbed：上传图片到你的图床（Sanyue ImgHub），返回可访问 URL。
 * 在文章/关于编辑页、各类图片字段、相册页用于「上传图片到图床」按钮。
 */
(function () {
	"use strict";

	var CONFIG = {
		maxSize: 2000,                        // 压缩后长边上限
		quality: 0.85                         // webp 质量
	};

	/** 选择图片 → 压缩 → 上传图床 → cb(url) */
	function pickAndUpload(cb) {
		var input = document.createElement("input");
		input.type = "file";
		input.accept = "image/*";
		input.onchange = function () {
			var file = input.files && input.files[0];
			if (!file) return;
			var compress = window.EditorUpload && window.EditorUpload.compress;
			var proceed = compress
				? compress(file, CONFIG.maxSize, CONFIG.quality)
				: Promise.resolve(file);
			proceed.then(function (imgOrFile) {
				var body = imgOrFile;
				var filename = file.name;
				if (typeof imgOrFile === "string") {
					var parts = imgOrFile.split(",");
					var mime = (parts[0].match(/:(.*?);/) || [, "image/webp"])[1];
					var bytes = Uint8Array.from(atob(parts[1]), function (char) { return char.charCodeAt(0); });
					body = new Blob([bytes], { type: mime });
					filename = file.name.replace(/\.\w+$/, ".webp");
				}
				return fetch("/api/imgbed", {
					method: "POST", body: body,
					headers: { "X-Filename": encodeURIComponent(filename) }
				});
			}).then(function (response) {
				return response.json();
			}).then(function (result) {
				if (!result.ok || !result.url) throw new Error(result.error || "图床未返回图片 URL（响应：" + JSON.stringify(result).slice(0, 200) + "）");
				if (cb) cb(result.url);
			}).catch(function (error) { window.EditorUX.toast("图床上传失败：" + error.message); });
		};
		input.click();
	}

	window.EditorImgBed = {
		CONFIG: CONFIG,
		pickAndUpload: pickAndUpload
	};
})();
