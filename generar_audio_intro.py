import asyncio
import edge_tts

TEXTOS = [
"""Las ciudades no nacen solamente de sus calles, sus edificios o sus paisajes. Nacen también de los sueños, del esfuerzo y de las acciones de quienes las habitan. Bella Vista, en el corazón de Tucumán, guarda entre sus calles una historia que merece ser contada. Una historia que comenzó hace muchos años y que fue creciendo con el trabajo, las ideas y el compromiso de generaciones.""",
"""Desde aquellos primeros tiempos, cuando el ferrocarril abrió nuevos caminos y la industria azucarera comenzó a marcar el rumbo de la región, Bella Vista fue construyendo su identidad. Fueron años de transformaciones, de crecimiento y de desafíos. Y en cada etapa hubo personas que, con su trabajo, sus conocimientos, sus iniciativas y sus sueños, contribuyeron a escribir nuevas páginas de nuestra historia.""",
"""Algunos dejaron su huella en la educación. Otros, en la cultura, el deporte, el trabajo, las instituciones, la vida social o el desarrollo de nuestra comunidad. Sus nombres forman parte de nuestra memoria colectiva. Sus acciones trascendieron su tiempo y permanecen, de distintas maneras, en la ciudad que hoy conocemos. Porque detrás de cada transformación hubo personas. Personas que imaginaron, que construyeron, que enseñaron, que trabajaron y que abrieron caminos para las generaciones que vendrían.""",
"""Hoy, Bella Vista sigue creciendo. Sus paisajes, sus espacios, sus instituciones y su gente son testimonio de una historia que no se detiene. Mirar nuestro pasado no significa solamente recordar lo que fuimos. Significa comprender quiénes somos y reconocer a quienes hicieron posible llegar hasta aquí.""",
"""Esta historia tiene muchos protagonistas. Algunos son ampliamente recordados; otros merecen volver a ocupar un lugar en nuestra memoria. Hoy queremos detenernos en sus vidas, conocer sus trayectorias y reconocer sus aportes. Porque una ciudad también se construye recordando a quienes la hicieron grande. Bella Vista: una historia compartida, muchas vidas que dejaron huella."""
]

async def main():
    for i, texto in enumerate(TEXTOS, 1):
        comunicar = edge_tts.Communicate(texto, "es-AR-ElenaNeural", rate="-3%", volume="+0%")
        await comunicar.save(f"public/video-intro/audio-{i}.mp3")

asyncio.run(main())
