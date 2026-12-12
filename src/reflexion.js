// Reflexión del día.
//  - Si escribes reflexiones/AAAA-MM-DD.txt (o .md), se usa tu texto: diapositiva, video y descripción.
//  - Si no, se añade una pregunta "Para meditar" basada en el evangelio (cambia cada día).
const fs = require('fs');
const path = require('path');

const PREGUNTAS = [
  '¿Qué palabra de este evangelio resuena hoy en tu corazón?',
  'Si Jesús te dijera hoy estas palabras a ti, ¿qué le responderías?',
  '¿Qué actitud de Jesús quieres imitar hoy?',
  '¿A quién puedes llevar hoy esta Buena Noticia?',
  '¿Qué te pide el Señor cambiar en tu vida a la luz de su Palabra?',
  '¿En qué momento de hoy puedes detenerte cinco minutos a orar con este texto?',
  '¿Qué miedo o preocupación quieres entregarle hoy a Dios?',
  '¿Dónde has visto hoy la mano de Dios actuando en tu vida?',
  '¿Qué personaje de este pasaje se parece más a ti? ¿Por qué?',
  '¿Por qué cosa concreta quieres dar gracias a Dios hoy?',
  '¿A quién necesitas perdonar o pedir perdón hoy?',
  '¿Cómo puedes vivir hoy la caridad con alguien de tu familia o tu trabajo?',
  '¿Qué promesa de Dios descubres en esta Palabra?',
  '¿Qué te impide seguir a Jesús con más libertad?',
  'Si escribieras una oración breve a partir de este evangelio, ¿qué dirías?',
  '¿Qué gesto pequeño de servicio puedes hacer hoy?',
  '¿Cómo te invita esta Palabra a confiar más en Dios?',
  '¿Qué te consuela y qué te desafía de este pasaje?',
  '¿Cómo puedes ser hoy luz para alguien que lo está pasando mal?',
  '¿Qué lugar ocupa la oración en tu día? ¿Qué puedes mejorar?',
  '¿Qué te dice este evangelio sobre el amor de Dios por ti?',
  '¿Qué decisión concreta tomas hoy después de escuchar esta Palabra?',
  '¿Hay alguien a quien hoy debas escuchar con más paciencia?',
  '¿Cómo puedes compartir tu fe hoy sin palabras, solo con tu ejemplo?',
  '¿Qué pecado o costumbre quieres dejar en manos de la misericordia de Dios?',
  '¿Cómo vivirías este día si de verdad creyeras lo que acabas de leer?',
  '¿Qué te enseña María, la Madre de Jesús, para escuchar mejor esta Palabra?',
  '¿Qué fruto quieres que esta Palabra dé en ti esta semana?',
  '¿Qué pobreza o necesidad a tu alrededor te está llamando hoy?',
  '¿Qué frase de hoy podrías repetir como oración durante el día?',
  '¿Cómo te prepara este evangelio para tu próxima Misa?',
];

function cargarReflexion(raiz, fecha) {
  for (const ext of ['txt', 'md']) {
    const f = path.join(raiz, 'reflexiones', `${fecha}.${ext}`);
    if (fs.existsSync(f)) {
      const texto = fs.readFileSync(f, 'utf8').replace(/^#.*\n/, '').trim();
      if (texto) return { tipo: 'reflexion', propia: true, nombre: 'Reflexión', cita: '', encabezado: 'Reflexión', texto };
    }
  }
  const dia = Math.floor(Date.parse(fecha + 'T00:00:00Z') / 86400000);
  const pregunta = PREGUNTAS[dia % PREGUNTAS.length];
  return { tipo: 'reflexion', propia: false, nombre: 'Para meditar', cita: '', encabezado: 'Para meditar', texto: pregunta };
}

module.exports = { cargarReflexion, PREGUNTAS };
