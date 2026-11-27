"""Gera os ícones do app (janela luminosa com losango) em public/icones.

Uso: python scripts/gerar_icones.py
"""
import os

from PIL import Image, ImageDraw, ImageFilter

BASE = 2048
FUNDO = (5, 10, 24, 255)
BRILHO = (86, 200, 255, 255)
DESTINO = os.path.join(os.path.dirname(__file__), "..", "public", "icones")


def desenhar(escala: float) -> Image.Image:
    """`escala` < 1 encolhe o desenho para caber na área segura do ícone mascarável."""
    imagem = Image.new("RGBA", (BASE, BASE), FUNDO)
    centro = BASE / 2
    raio = BASE * 0.34 * escala

    def losango(r):
        return [(centro, centro - r), (centro + r, centro), (centro, centro + r), (centro - r, centro)]

    halo = Image.new("RGBA", (BASE, BASE), (0, 0, 0, 0))
    ImageDraw.Draw(halo).polygon(losango(raio * 1.05), fill=(86, 200, 255, 110))
    imagem.alpha_composite(halo.filter(ImageFilter.GaussianBlur(BASE * 0.06)))

    traco = ImageDraw.Draw(imagem)
    traco.polygon(losango(raio), fill=(12, 30, 66, 255), outline=BRILHO, width=int(BASE * 0.022 * escala))
    traco.polygon(losango(raio * 0.42), fill=BRILHO)
    return imagem


def main():
    os.makedirs(DESTINO, exist_ok=True)
    normal = desenhar(1.0)
    for tamanho in (192, 512):
        normal.resize((tamanho, tamanho), Image.LANCZOS).save(os.path.join(DESTINO, f"icone-{tamanho}.png"))
    desenhar(0.72).resize((512, 512), Image.LANCZOS).save(os.path.join(DESTINO, "icone-512-mascara.png"))
    normal.resize((180, 180), Image.LANCZOS).convert("RGB").save(os.path.join(DESTINO, "..", "..", "src", "app", "apple-icon.png"))
    normal.resize((64, 64), Image.LANCZOS).save(os.path.join(DESTINO, "..", "..", "src", "app", "icon.png"))
    print("ícones gerados em", os.path.normpath(DESTINO))


main()
