import mongoose from 'mongoose';
import { LIMITS, isDate, priorities } from './validation.js';

const taskSchema = new mongoose.Schema({
  title: { type:String, required:true, trim:true, maxlength:LIMITS.title },
  owner: { type:String, default:null, trim:true, maxlength:LIMITS.owner },
  dueDate: { type:String, default:null, validate:(value) => value === null || isDate(value) },
  priority: { type:String, enum:priorities, default:'normal' },
  completed: { type:Boolean, default:false },
  createdAt: { type:Date, default:Date.now, immutable:true },
}, { versionKey:false });

const noteSchema = new mongoose.Schema({
  text: { type:String, required:true, maxlength:LIMITS.text },
  summary: { type:String, required:true, trim:true, maxlength:LIMITS.summary },
  tasks: { type:[taskSchema], default:[], validate:(items) => items.length <= LIMITS.tasks },
  createdAt: { type:Date, default:Date.now, immutable:true, index:true },
}, { versionKey:false });
noteSchema.index({ 'tasks._id':1 });

function serializeTask(task, noteId) {
  return {
    id:String(task._id), noteId:String(noteId), title:task.title, owner:task.owner ?? null,
    dueDate:task.dueDate ?? null, priority:task.priority, completed:task.completed,
    createdAt:task.createdAt.toISOString(),
  };
}
function serializeNote(note) {
  return {
    id:String(note._id), text:note.text, summary:note.summary, createdAt:note.createdAt.toISOString(),
    tasks:note.tasks.map((task) => serializeTask(task, note._id)),
  };
}

export function createRepository(connection = mongoose.connection) {
  const Note = connection.models.Note ?? connection.model('Note', noteSchema);
  return {
    async createNote(note) {
      return serializeNote(await Note.create(note));
    },
    async listNotes() {
      return (await Note.find().sort({ createdAt:-1, _id:-1 }).lean()).map(serializeNote);
    },
    async listTasks() {
      const notes = await Note.find({ 'tasks.0':{ $exists:true } }).select('tasks').lean();
      return notes.flatMap((note) => note.tasks.map((task) => serializeTask(task, note._id)))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    },
    async updateTask(id, changes) {
      const taskId = new mongoose.Types.ObjectId(id);
      const set = Object.fromEntries(Object.entries(changes).map(([key, value]) => ['tasks.$.' + key, value]));
      const note = await Note.findOneAndUpdate({ 'tasks._id':taskId }, { $set:set }, {
        returnDocument: 'after', runValidators:true, projection:{ tasks:{ $elemMatch:{ _id:taskId } } },
      }).lean();
      return note?.tasks?.length ? serializeTask(note.tasks[0], note._id) : null;
    },
  };
}
