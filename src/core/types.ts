export interface Todo {
  id: string
  title: string
  done: boolean
  createdAt: number
}

export interface TodoStore {
  add(title: string): Todo
  list(): Todo[]
  complete(id: string): boolean
  remove(id: string): boolean
}
