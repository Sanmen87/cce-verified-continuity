def ready():
    return 7

def unpack(bundle):
    unpack, label = bundle
    return unpack()

def iterate(actions):
    for iterate in actions:
        return iterate()
    return 0

def ordinary():
    return ready()

def outer():
    def ready():
        return 8
    return ready()

def argument(ready):
    return ready()
