(function () {
  'use strict';

  // Confirmación antes de borrar publicaciones
  document.querySelectorAll('form[data-confirm]').forEach(function (form) {
    form.addEventListener('submit', function (event) {
      if (!window.confirm(form.getAttribute('data-confirm'))) {
        event.preventDefault();
      }
    });
  });

  // Vista previa de las fotos elegidas (máximo 3)
  var input = document.getElementById('photos');
  var preview = document.getElementById('photo-preview');

  if (input && preview) {
    input.addEventListener('change', function () {
      preview.innerHTML = '';
      var files = Array.prototype.slice.call(input.files).slice(0, 3);

      if (input.files.length > 3) {
        window.alert('Como máximo podés subir 3 fotos por producto.');
        input.value = '';
        return;
      }

      files.forEach(function (file) {
        if (!/^image\//.test(file.type)) return;
        var figure = document.createElement('figure');
        var img = document.createElement('img');
        var caption = document.createElement('figcaption');
        img.src = URL.createObjectURL(file);
        img.alt = file.name;
        img.onload = function () { URL.revokeObjectURL(img.src); };
        caption.textContent = file.name;
        figure.appendChild(img);
        figure.appendChild(caption);
        preview.appendChild(figure);
      });
    });
  }

  // Miniaturas de la ficha de producto
  var mainPhoto = document.getElementById('main-photo');
  document.querySelectorAll('.thumb').forEach(function (thumb) {
    thumb.addEventListener('click', function () {
      if (!mainPhoto) return;
      mainPhoto.src = thumb.getAttribute('data-src');
    });
  });
})();
