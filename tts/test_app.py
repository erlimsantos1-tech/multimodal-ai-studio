import tempfile
import unittest

import numpy as np

from app import LIMITE_CARACTERES, criar_app, dividir_frases


class ServicoDeVoz(unittest.TestCase):
    def setUp(self):
        self.pasta = tempfile.TemporaryDirectory()
        self.frases = []

        def falso(frase, idioma):
            self.frases.append((idioma, frase))
            return np.zeros(2400, dtype=np.float32), 24000

        self.cliente = criar_app(falso, self.pasta.name).test_client()

    def tearDown(self):
        self.pasta.cleanup()

    def pedir(self, corpo):
        resposta = self.cliente.post("/tts", json=corpo)
        resposta.get_data()
        resposta.close()
        return resposta

    def test_gera_wav_e_reaproveita_o_cache(self):
        primeira = self.pedir({"texto": "Um gato. Outro gato."})
        segunda = self.pedir({"texto": "Um gato. Outro gato."})
        self.assertEqual(primeira.status_code, 200)
        self.assertEqual(primeira.mimetype, "audio/wav")
        self.assertEqual(primeira.data[:4], b"RIFF")
        self.assertEqual((primeira.headers["X-Cache"], segunda.headers["X-Cache"]), ("nao", "sim"))
        self.assertEqual(self.frases, [("pt", "Um gato."), ("pt", "Outro gato.")])

    def test_troca_a_voz_pelo_idioma_sem_misturar_o_cache(self):
        self.pedir({"texto": "Un gato."})
        espanhol = self.pedir({"texto": "Un gato.", "idioma": "es"})
        self.assertEqual(espanhol.headers["X-Cache"], "nao")
        self.assertEqual(self.frases, [("pt", "Un gato."), ("es", "Un gato.")])
        self.assertEqual(self.pedir({"texto": "Un gato.", "idioma": "xx"}).status_code, 400)

    def test_recusa_texto_vazio_longo_ou_de_outro_tipo(self):
        self.assertEqual(self.pedir({"texto": "  "}).status_code, 400)
        self.assertEqual(self.pedir({"texto": 5}).status_code, 400)
        self.assertEqual(self.pedir([1]).status_code, 400)
        self.assertEqual(self.pedir({"texto": "a" * (LIMITE_CARACTERES + 1)}).status_code, 413)

    def test_divide_em_frases(self):
        self.assertEqual(dividir_frases("Oi! Tudo bem? Sim."), ["Oi!", "Tudo bem?", "Sim."])


if __name__ == "__main__":
    unittest.main()
