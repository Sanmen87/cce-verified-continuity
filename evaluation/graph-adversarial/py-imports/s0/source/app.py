from bridge import exposed as clean
import ops as mod

def run():
    return clean() + mod.normalize()

def receiver(mod):
    return mod.normalize()

def callback(clean):
    return clean()
