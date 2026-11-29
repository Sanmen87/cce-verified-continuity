def mark(fn):
    return fn

class Left:
    def execute(self):
        return 1

class Right:
    def execute(self):
        return 2

@mark
def dispatch(receiver):
    return receiver.execute()

def invoke(callback):
    return callback()
