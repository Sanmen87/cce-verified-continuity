import bridge as api
from bridge import finish as done

class Job(api.Service):
    def run(self):
        return self.calculate()

def finish():
    return done()

def callback(done):
    return done()
